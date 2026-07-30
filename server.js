import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { Board } from './board.js';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

// Serve all static files inside the /public folder
app.use(express.static('public'));

// Store active games in memory: Map<socketId, BoardInstance>
const activeGames = new Map();

io.on('connection', (socket) => {
    console.log(`Player connected: ${socket.id}`);

    // Handler: Start a new game
    socket.on('start_game', (level = 1) => {
        const board = new Board(level);
        activeGames.set(socket.id, board);
        
        // Send initial public state back to player
        socket.emit('game_state', board.getPublicState());
    });

    // Handler: Flip tile request
    socket.on('flip_tile', ({ row, col }) => {
        const board = activeGames.get(socket.id);
        if (board) {
            board.flipTile(row, col);
            // Broadcast sanitized update
            socket.emit('game_state', board.getPublicState());
        }
    });

    // Handler: Clean up memory when player closes tab
    socket.on('disconnect', () => {
        activeGames.delete(socket.id);
        console.log(`Player disconnected: ${socket.id}`);
    });
});

const PORT = process.env.PORT || 3000;
// Binding to '0.0.0.0' tells the server to listen to ALL local network requests
httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Voltorb Flip server live on LAN!`);
});