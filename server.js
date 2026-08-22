const WebSocket = require('ws');
const http = require('http');
const url = require('url');

const AUTH_TOKEN = "2353"; // আপনার গোপন চাবি (App এর সাথে মিল থাকতে হবে)
const port = process.env.PORT || 8080;

// Render-এ রান করার জন্য প্রয়োজনীয় HTTP সার্ভার
const server = http.createServer((req, res) => {
    res.writeHead(200);
    res.end("TTCS Secure Chat Server is Live!");
});

const wss = new WebSocket.Server({ server });
const clients = new Map(); // User ID -> Socket
const groups = new Map();  // Group ID -> Set of Sockets

wss.on('connection', (ws, req) => {
    // কানেকশন হওয়ার সময় সিক্রেট চাবিটি চেক করা হচ্ছে
    const parameters = url.parse(req.url, true).query;
    
    if (parameters.auth !== AUTH_TOKEN) {
        console.log("Access Denied: Invalid Token");
        ws.close(1008, "Invalid Token");
        return;
    }

    // ইউজারের জন্য একটি ৬ অক্ষরের র‍্যান্ডম আইডি তৈরি করা
    const id = Math.random().toString(36).substr(2, 6).toUpperCase();
    clients.set(id, ws);
    console.log(`New user connected: ${id}`);
    
    // ইউজারকে স্বাগতম বার্তা এবং তার আইডি পাঠানো
    ws.send(JSON.stringify({ type: 'welcome', id: id }));

    ws.on('message', (data) => {
        try {
            const msg = JSON.parse(data);
            
            // প্রাইভেট মেসেজ হ্যান্ডলিং
            if (msg.type === 'message') {
                const target = clients.get(msg.to);
                if (target) {
                    target.send(JSON.stringify({ 
                        type: 'message', 
                        from: id, 
                        text: msg.text 
                    }));
                }
            } 
            // নতুন গ্রুপ তৈরি করা
            else if (msg.type === 'create_group') {
                const gId = Math.random().toString(36).substr(2, 6).toUpperCase();
                groups.set(gId, new Set([ws]));
                ws.send(JSON.stringify({ type: 'group_created', groupId: gId }));
            } 
            // গ্রুপে জয়েন করা
            else if (msg.type === 'join_group') {
                if (groups.has(msg.groupId)) {
                    groups.get(msg.groupId).add(ws);
                    ws.send(JSON.stringify({ type: 'group_joined', groupId: msg.groupId }));
                }
            } 
            // গ্রুপ মেসেজ হ্যান্ডলিং
            else if (msg.type === 'group_message') {
                const grp = groups.get(msg.groupId);
                if (grp) {
                    grp.forEach(c => {
                        if (c !== ws) {
                            c.send(JSON.stringify({ 
                                type: 'group_message', 
                                from: id, 
                                groupId: msg.groupId, 
                                text: msg.text 
                            }));
                        }
                    });
                }
            }
        } catch (e) {
            console.error("Message error:", e.message);
        }
    });

    ws.on('close', () => {
        clients.delete(id);
        console.log(`User disconnected: ${id}`);
    });
});

server.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});
