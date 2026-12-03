local http = require("neocloud:http")

http.on_request(function(req)
	if req.method == "GET" and req.path == "/api/health" then
		return { status = "ok" }
	end
	if req.method == "GET" and (req.path == "/api/session") then
		return http.response(503, {
			status = "unavailable",
			code = "pty-provider-unavailable",
			error = "This node has no terminal session provider.",
		})
	end
	return http.response(404, { error = "Not found." })
end)
