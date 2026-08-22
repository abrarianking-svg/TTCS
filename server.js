const WebSocket = require('ws');
const http = require('http');
const url = require('url');

const AUTH_TOKEN = "2353"; // অ্যাপ কানেকশন কি
const ADMIN_KEY = "23532353"; // আপনার নতুন অ্যাডমিন কি
const port = process.env.PORT || 8080;

const server = http.createServer((req, res) => {
    res.writeHead(200);
    res.end("TTCS Secure Admin Server is Live!");
});

const wss = new WebSocket.Server({ server });
const clients = new Map();
const groups = new Map();

// অনলাইন ইউজার সংখ্যা ব্রডকাস্টিং
function broadcastOnlineCount() {
    const payload = JSON.stringify({ 
        type: 'online_count', 
        count: clients.size 
    });
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) client.send(payload);
    });
}

wss.on('connection', (ws, req) => {
    const parameters = url.parse(req.url, true).query;
    if (parameters.auth !== AUTH_TOKEN) {
        ws.close(1008, "Invalid Token");
        return;
    }

    const id = Math.random().toString(36).substr(2, 6).toUpperCase();
    clients.set(id, ws);
    broadcastOnlineCount();
    
    ws.send(JSON.stringify({ type: 'welcome', id: id }));

    ws.on('message', (data) => {
        try {
            const msg = JSON.parse(data);
            
            // অ্যাডমিন রিকোয়েস্ট হ্যান্ডলিং
            if (msg.type === 'request_user_list') {
                if (msg.adminKey === ADMIN_KEY) {
                    const userList = Array.from(clients.keys());
                    ws.send(JSON.stringify({ 
                        type: 'admin_user_list', 
                        users: userList 
                    }));
                }
                return;
            }

            if (msg.type === 'message') {
                const target = clients.get(msg.to);
                if (target) target.send(JSON.stringify({ type: 'message', from: id, text: msg.text }));
            } else if (msg.type === 'create_group') {
                const gId = Math.random().toString(36).substr(2, 6).toUpperCase();
                groups.set(gId, new Set([ws]));
                ws.send(JSON.stringify({ type: 'group_created', groupId: gId }));
            } else if (msg.type === 'join_group') {
                if (groups.has(msg.groupId)) {
                    groups.get(msg.groupId).add(ws);
                    ws.send(JSON.stringify({ type: 'group_joined', groupId: msg.groupId }));
                }
            } else if (msg.type === 'group_message') {
                const grp = groups.get(msg.groupId);
                if (grp) grp.forEach(c => {
                    if (c !== ws) c.send(JSON.stringify({ type: 'group_message', from: id, groupId: msg.groupId, text: msg.text }));
                });
            }
        } catch (e) {}
    });

    ws.on('close', () => {
        clients.delete(id);
        broadcastOnlineCount();
    });
});

server.listen(port);
