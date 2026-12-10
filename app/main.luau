-- Terminal: one human, one window, one session on the operator-selected terminal command, through the operator's
-- loopback provider. There is no route that takes a command, a program or a path: opening a session takes no options, and
-- what runs is the provider's configuration. The provider scopes each session to the originating window (`x-window`).
local Reply = require("reply")
local Provider = require("provider")
local Relay = require("relay")
local http = require("neocloud:http")

-- Show up on the NeoCloud desktop (flying-dice/neocloud-apps owns the shared `registry` namespace and this app
-- allowlists its URI in neocloud.json). The entry updates whenever the app loads.
pcall(function()
	require("kv://apps/registry"):put("terminal", {
		title = "Terminal", url = "/apps/terminal/", icon = "chevron_left_slash_chevron_right", color = "#1c1c1e",
		description = "A terminal session on this machine.",
	})
end)

local CODE = "pty-provider-unavailable"
local MAX_INPUT_BASE64 = 2732 -- base64 of a 2 KiB write

-- Keep the provider window scope independent of browser access and NeoCloud control credentials.
local function window_of(req)
	local id = req:header("x-window")
	if type(id) ~= "string" or #id ~= 32 or not id:match("^[0-9a-f]+$") then
		return nil
	end
	return "terminal:" .. id
end

local function through(method: string, path: string, window: string, body: string?)
	local status, doc = Provider.call(method, path, { window = window, body = body })
	return Relay.answer(CODE, status, doc)
end

http.on_request(function(req)
	if req.method == "GET" and req.path == "/api/health" then
		return { status = "ok" }
	end
	if req.path:sub(1, 5) ~= "/api/" then
		return http.response(404, { error = "Not found." })
	end
	-- Window-scoped routes require a custom header, so a cross-origin browser cannot call them without a CORS preflight.
	local site = req:header("sec-fetch-site")
	if site and site ~= "same-origin" then
		return Reply.failure(403, "Open Terminal directly to use a session.", "wrong-origin")
	end
	-- availability: asks the provider, so a missing one is a 503 and never an empty success
	if req.method == "GET" and req.path == "/api/session" then
		local status, doc = Provider.call("GET", "/v1/machine")
		if status == 200 then
			return Reply.json(200, { available = true })
		end
		return Relay.answer(CODE, status, doc)
	end
	local window = window_of(req)
	if not window then
		return Reply.failure(400, "The request needs a Terminal window identifier.", "bad-window")
	end
	if req.method == "POST" and req.path == "/api/session" then
		if req:length() > 2 then
			return Reply.failure(422, "Opening a session takes no options.", "no-options")
		end
		local text = req:text()
		if text ~= "" and text ~= "{}" then
			return Reply.failure(422, "Opening a session takes no options.", "no-options")
		end
		return through("POST", "/v1/sessions", window, "{}")
	end
	local id, op = req.path:match("^/api/session/([%w_%-]+)/(%a+)$")
	if not id then
		id = req.path:match("^/api/session/([%w_%-]+)$")
	end
	if id and #id > 64 then
		return Reply.failure(404, "No such session.", "no-such-session")
	end
	if id and req.method == "GET" and op == "output" then
		local cursor = req:param("after") or "0"
		local after = #cursor <= 15 and cursor:match("^%d+$") and tonumber(cursor)
		if not after or after < 0 or after ~= math.floor(after) then
			return Reply.failure(422, "after is a byte offset.", "bad-offset")
		end
		return through("GET", "/v1/sessions/" .. id .. "/output?after=" .. string.format("%d", after), window)
	end
	if id and req.method == "POST" and op == "input" then
		local body, failure = Reply.body(req)
		if not body then
			return failure
		end
		local data = body:get("data")
		if type(data) ~= "string" or #data > MAX_INPUT_BASE64 or #data % 4 ~= 0 or not data:match("^[A-Za-z0-9+/]*=?=?$")
			or (#data == MAX_INPUT_BASE64 and data:sub(-1) ~= "=") then
			return Reply.failure(422, "data is base64.", "bad-input")
		end
		return through("POST", "/v1/sessions/" .. id .. "/input", window, '{"data":"' .. data .. '"}')
	end
	if id and req.method == "POST" and op == "resize" then
		local body, failure = Reply.body(req)
		if not body then
			return failure
		end
		local rows, cols = body:get("rows"), body:get("cols")
		if type(rows) ~= "number" or type(cols) ~= "number" or rows ~= math.floor(rows) or cols ~= math.floor(cols)
			or rows < 2 or rows > 200 or cols < 2 or cols > 500 then
			return Reply.failure(422, "Terminal size must be 2–500 columns by 2–200 rows.", "bad-size")
		end
		return through("POST", "/v1/sessions/" .. id .. "/resize", window, string.format('{"rows":%d,"cols":%d}', rows, cols))
	end
	if id and req.method == "DELETE" and op == nil then
		return through("DELETE", "/v1/sessions/" .. id, window)
	end
	return http.response(404, { error = "Not found." })
end)
