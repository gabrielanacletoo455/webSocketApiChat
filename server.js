const WebSocket = require("ws");
const { v4: uuid } = require("uuid"); // npm install uuid
const Database = require('./database'); 


const wss = new WebSocket.Server({ port: 8080 });
const db = new Database(); 


const clients = new Map();


wss.on("connection", (ws) => {
  const id = uuid();
  clients.set(id, { ws, name: null });

  console.log(`Cliente conectado: ${id}`);

  // ws.send(JSON.stringify({ type: "welcome", id }));

  ws.on("message", async (message) => {
    try {
      const data = JSON.parse(message.toString());

      if(data.type === "message" && data.name){
        const client = clients.get(id);
        if(client) {
          client.name = data.name;
          client.isAuthenticated = true;

          console.log(`Cliente ${id} autenticado com nome: ${data.name}`);

          // Carregar mensagens do banco
          await sendRecentMessages(ws);
          broadcastUsers();
        }
      }

      

      // Processar mensagens de chat
      if (data.type === "message" && data.text) {
        const client = clients.get(id);
        if (client && client.isAuthenticated) {
          const messageData = {
            id: uuid(),
            text: data.text,
            author: client.name,
            timestamp: new Date().toISOString(),
            createdAt: Date.now()
          };

          try {
            // Salvar no banco
            await db.saveMessage(messageData);
            
            // Limpar mensagens antigas
            await db.cleanOldMessages();
            
            // Broadcast para todos
            broadcastMessage(messageData);
          } catch (err) {
            console.error('Erro ao salvar mensagem:', err);
          }
        }
      }

    } catch (err) {
      console.error("Erro ao processar mensagem:", err);
    }
  });

  ws.on("close", () => {
    clients.delete(id);
    console.log(`Cliente desconectou: ${id}`);
    broadcastUsers();
  });

function broadcastMessage(messageData) {
  clients.forEach((client) => {
    if (client.ws.readyState === WebSocket.OPEN && client.isAuthenticated) {
      client.ws.send(JSON.stringify({type: "message", ...messageData}));
    }
  });
}
async function sendRecentMessages(ws) {
  try {
    const recentMessages = await db.getRecentMessages(50);
    const payload = JSON.stringify({ 
      type: "recent_messages", 
      messages: recentMessages 
    });
    
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  } catch (err) {
    console.error('Erro ao carregar mensagens:', err);
  }
}

// Função para limpar mensagens antigas
function cleanOldMessages() {
  const oneDayAgo = Date.now() - (24 * 60 * 60 * 1000);
  const initialLength = messages.length;
  
  // Manter apenas mensagens dos últimos 24 horas
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].createdAt < oneDayAgo) {
      messages.splice(i, 1);
    }
  }
  
  if (messages.length !== initialLength) {
    console.log(`Limpeza: ${initialLength - messages.length} mensagens antigas removidas`);
  }
}

function broadcastUsers() {
  const users = [];
  clients.forEach((client, id) => {
    if (client.isAuthenticated && client.name) {
      users.push({ id, name: client.name });
    }
  });

  const payload = JSON.stringify({ type: "users", users });

  clients.forEach((client) => {
    if (client.ws.readyState === WebSocket.OPEN && client.isAuthenticated) {
      client.ws.send(payload);
    }
  });
}

});



console.log("Servidor WebSocket rodando na porta 8080");
