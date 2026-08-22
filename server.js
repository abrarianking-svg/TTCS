const http = require("http");
const express = require("express");
const WebSocket = require("ws");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const users = new Map();
const groups = new Map();

function createId() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

app.get("/", (req, res) => {
  res.send("TTGS server is running");
});

wss.on("connection", (ws) => {
  const userId = createId();

  users.set(userId, {
    ws,
    groups: new Set()
  });

  ws.send(JSON.stringify({
    type: "welcome",
    id: userId
  }));

  ws.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());

      // Only plain text is allowed.
      if (msg.type === "message") {
        if (
          typeof msg.to !== "string" ||
          typeof msg.text !== "string" ||
          msg.text.length === 0 ||
          msg.text.length > 2000
        ) {
          return;
        }

        // Block emoji and control characters.
        if (/[^\x20-\x7E\r\n\t]/.test(msg.text)) {
          return;
        }

        const receiver = users.get(msg.to);

        if (receiver && receiver.ws.readyState === WebSocket.OPEN) {
          receiver.ws.send(JSON.stringify({
            type: "message",
            from: userId,
            text: msg.text
          }));
        }
      }

      // Create temporary group
      if (msg.type === "create_group") {
        const groupId = createId();

        groups.set(groupId, {
          owner: userId,
          members: new Set([userId])
        });

        users.get(userId).groups.add(groupId);

        ws.send(JSON.stringify({
          type: "group_created",
          groupId
        }));
      }

      // Join temporary group
      if (msg.type === "join_group") {
        const group = groups.get(msg.groupId);

        if (!group) return;

        group.members.add(userId);
        users.get(userId).groups.add(msg.groupId);

        ws.send(JSON.stringify({
          type: "group_joined",
          groupId: msg.groupId
        }));
      }

      // Group text
      if (msg.type === "group_message") {
        const group = groups.get(msg.groupId);

        if (!group || !group.members.has(userId)) return;

        if (
          typeof msg.text !== "string" ||
          msg.text.length === 0 ||
          msg.text.length > 2000
        ) {
          return;
        }

        if (/[^\x20-\x7E\r\n\t]/.test(msg.text)) {
          return;
        }

        for (const memberId of group.members) {
          if (memberId === userId) continue;

          const member = users.get(memberId);

          if (
            member &&
            member.ws.readyState === WebSocket.OPEN
          ) {
            member.ws.send(JSON.stringify({
              type: "group_message",
              groupId: msg.groupId,
              from: userId,
              text: msg.text
            }));
          }
        }
      }
    } catch (error) {
      console.log("Invalid message");
    }
  });

  ws.on("close", () => {
    const user = users.get(userId);

    if (!user) return;

    for (const groupId of user.groups) {
      const group = groups.get(groupId);

      if (!group) continue;

      group.members.delete(userId);

      // Destroy group when nobody remains.
      if (group.members.size === 0) {
        groups.delete(groupId);
      }
    }

    users.delete(userId);
  });
});

const PORT = process.env.PORT || 10000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`TTGS server running on port ${PORT}`);
});
