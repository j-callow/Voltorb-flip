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

// Global top-10 leaderboard array: [{ id, name, coins, level }]
let leaderboard = [];

function updateLeaderboard(sessionId, name, coins, level) {
    if (!coins || coins <= 0) return;

    const existingIndex = leaderboard.findIndex(entry => entry.id === sessionId);
    if (existingIndex !== -1) {
        leaderboard[existingIndex].name = name;
        leaderboard[existingIndex].coins = Math.max(leaderboard[existingIndex].coins, coins);
        leaderboard[existingIndex].level = Math.max(leaderboard[existingIndex].level, level);
    } else {
        leaderboard.push({ id: sessionId, name, coins, level });
    }

    // Sort descending by highest coins, then highest level
    leaderboard.sort((a, b) => b.coins - a.coins || b.level - a.level);
    leaderboard = leaderboard.slice(0, 10); // Keep top 10

    // Broadcast updated leaderboard to ALL connected clients
    io.emit('leaderboard_update', leaderboard);
}

io.on('connection', (socket) => {
    let clientSessionId = null;



    const stopTimer = (session) => {
        if (session && session.timerInterval) {
            clearInterval(session.timerInterval);
            session.timerInterval = null;
        }
    };

    // Send initial leaderboard snapshot to newly connected socket
    socket.emit('leaderboard_update', leaderboard);

    const sendGameState = (session) => {
        if (!session) return;
        socket.emit('game_state', {
            ...session.board.getPublicState(),
            bankedCoins: session.bankedCoins,
            timeLeft: session.timeLeft,
            isTimeout: session.isTimeout,
            awaitingInitials: session.awaitingInitials,
            level: session.level,
            finalCoins: session.finalCoins
        });
    };

    const startTimer = (session) => {
        stopTimer(session);


        session.timerInterval = setInterval(() => {


            session.timeLeft--;

            // TIME EXPIRED TERMINATION
            if (session.timeLeft <= 0) {
                session.timeLeft = 0;
                session.board.status = "BUST";
                session.board.currentPayout = 0;
                session.board.revealAll();

                // Hard reset banked coins and demote to Level 1
                session.finalCoins = session.bankedCoins
                session.finalLevel = session.level
                session.bankedCoins = 0;
                session.level = 1;
                session.isTimeout = true;

                session.awaitingInitials = true

                //Push final score to leaderboard
                updateLeaderboard(clientSessionId, session.playerName, session.finalCoins, session.level);


                stopTimer(session);
            }

            sendGameState(session);
        }, 1000);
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
                timeLeft: 300,
                isTimeout: false,
                timerInterval: null,
                socketId: socket.id,
                finalCoins: 0,
                finalLevel: 1
            };
            activeSessions.set(sessionId, session);
            startTimer(session);
        } else {
            // Update the socket ID reference on reconnect
            session.socketId = socket.id;
        }

        startTimer(session);
        sendGameState(session);
    });

    // Handler: Update player name
    socket.on('set_name', ({ name }) => {
        if (!clientSessionId) return;
        const session = activeSessions.get(clientSessionId);
        if (!session || !name.trim()) return;

        session.playerName = name.trim().slice(0, 3).toUpperCase(); // Max 3 chars
        sendGameState(session);
    });

    // Handler: Start new round / Next level
    socket.on('start_game', () => {
        const session = activeSessions.get(clientSessionId);
        if (!session) return;

        // Reset game board using session's current level
        session.board = new Board(session.level);
        sendGameState(session);
    });

    //Handler: Hard reset game
    socket.on('game_reset', () => {
        const session = activeSessions.get(clientSessionId);
        if (!session) return;

        //Reset level and timer if game reset during round
        if (session.board.status == "PLAYING"){

          hardReset(session)

        }

        //Generate new board and restart game and timer
        session.board = new Board(session.level);
        startTimer(session)
        sendGameState(session);
    });
function hardReset(session){
    // Reset game to level 1
    session.level = 1;


    //Reset timer to 5 minutes
    session.timeLeft = 300; // 5-minute limit
    session.isTimeout = false;

    //Reset banked coins
    session.bankedCoins = 0
}
    // Handler: Arcade Initials Submission
    socket.on('submit_initials', ({ initials }) => {
        if (!clientSessionId) return;
        const session = activeSessions.get(clientSessionId);
        if (!session) return;

        const cleanInitials = (initials || 'AAA').trim().toUpperCase().slice(0, 3);
        session.playerName = cleanInitials;
        session.awaitingInitials = false;

        // Post final score to global leaderboard
        if (session.finalCoins > 0) {
            updateLeaderboard(clientSessionId, cleanInitials, session.finalCoins, session.finalLevel);
        }
        hardReset(session)
        sendGameState(session);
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
                // Update leaderboard on round clear
               // updateLeaderboard(clientSessionId, session.playerName, session.bankedCoins, session.level);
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