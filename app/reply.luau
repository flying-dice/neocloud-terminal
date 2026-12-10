local http = require("neocloud:http")

local Reply = {}
local headers = { ["cache-control"] = "no-store" }

function Reply.failure(status, message, code)
	return http.response(status, { error = message, code = code }, headers)
end

function Reply.json(status, payload)
	return http.response(status, payload, headers)
end

-- The request's JSON object, or `nil` and the response to send. Small bodies only.
function Reply.body(req)
	if req:length() > 4096 then
		return nil, Reply.failure(413, "The request is too large.", "too-large")
	end
	local ok, payload = pcall(req.json, req)
	if not ok or type(payload) ~= "userdata" then
		return nil, Reply.failure(400, "Use a JSON object.", "bad-body")
	end
	return payload
end

return Reply
