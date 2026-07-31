import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { Board } from './board.js';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

// Serve all static files inside the /public folder
app.use(express.static('public'));


const activeSessions = new Map();
io.on('connection', (socket) => {
    let clientSessionId = null;

    const sendGameState = (session) => {
        if (!session) return;
        socket.emit('game_state', {
            ...session.board.getPublicState(),
            bankedCoins: session.bankedCoins
        });
    };

    // Handler: Authenticate session on connect/reconnect
    socket.on('init_session', ({ sessionId }) => {
        clientSessionId = sessionId;

        let session = activeSessions.get(sessionId);

        // If new session, create it at Level 1
        if (!session) {
            session = {
                board: new Board(1),
                level: 1,
                bankedCoins: 0,
                socketId: socket.id
            };
            activeSessions.set(sessionId, session);
        } else {
            // Update the socket ID reference on reconnect
            session.socketId = socket.id;
        }

        sendGameState(session);
    });
    // Handler: Start new round / Next level
    socket.on('start_game', () => {
        const session = activeSessions.get(clientSessionId);
        if (!session) return;

        // Reset game board using session's current level
        session.board = new Board(session.level);
        sendGameState();
    });

    // Handler: Flip tile
    socket.on('flip_tile', ({ row, col }) => {
        const session = activeSessions.get(clientSessionId);
        if (!session || session.board.status !== "PLAYING") return;

        const flipped = session.board.flipTile(row, col);

        if (flipped) {
            // Handle Win Progression
            if (session.board.status === "WON") {
                session.bankedCoins += session.board.currentPayout;
                if (session.level < 7) session.level++;
            }
            // Handle Bust Demotion
            else if (session.board.status === "BUST") {
                session.level = session.board.dropOnLoss();
            }

            sendGameState(session);
        }
    });

    socket.on('disconnect', () => {
    });
});

const PORT = process.env.PORT || 3000;
// Binding to '0.0.0.0' tells the server to listen to ALL local network requests
httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Voltorb Flip server live on LAN!`);
});