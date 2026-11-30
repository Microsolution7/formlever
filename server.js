// FormLever server (v2). Node.js standard library only.
// Run: node server.js   (PORT env var optional, default 3000)
// All request-handling logic lives in app.js (shared with the Vercel entry
// point in api/index.js); this file only creates the HTTP server.
const http = require('node:http');
const { handleRequest } = require('./app');

const PORT = process.env.PORT || 3000;

const server = http.createServer(handleRequest);

server.listen(PORT, () => {
  console.log(`FormLever running at http://localhost:${PORT}`);
});
