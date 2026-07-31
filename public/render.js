// Connect to the backend server
const socket = io();

// Stores DOM node references for tiles
const tileElements = Array(5).fill(null).map(() => Array(5));

let currentGameState = null;
let isDomBuilt = false;

const VOLTORB_SPRITE_URL = "/sprites/Voltorb.png";

// Retrieve existing Session ID or create a new unique token
let sessionId = localStorage.getItem('voltorb_session_id');
if (!sessionId) {
    sessionId = 'sess_' + Math.random().toString(36).substring(2, 9) + Date.now();
    localStorage.setItem('voltorb_session_id', sessionId);
}

// ====================================================
// 1. SOCKET LISTENERS & HANDLERS
// ====================================================

socket.on('connect', () => {
    socket.emit('init_session', { sessionId });
});

// Server sends fresh public state whenever a tile flips or game starts
socket.on('game_state', (state) => {
    currentGameState = state;
    if (!isDomBuilt) {
        buildGridDOM();
        isDomBuilt = true;
    }
    render();
});

function startNewGame() {
    isDomBuilt = false; // Trigger DOM rebuild on new game
    socket.emit('start_game', 1); // Request Level 1 game
}

function handleTileClick(row, col) {
    if (currentGameState && currentGameState.status === "PLAYING") {
        socket.emit('flip_tile', { row, col });
    }
}

// ====================================================
// 2. DOM RENDERING ENGINE
// ====================================================
function buildGridDOM() {
    const boardEl = document.getElementById("board");
    boardEl.innerHTML = "";



    for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
            const container = document.createElement("div");
            container.className = "tile-container";

            const card = document.createElement("div");
            card.className = "tile-card";
            card.onclick = () => handleTileClick(r, c);

            const front = document.createElement("div");
            front.className = "tile-face tile-front";

            const back = document.createElement("div");
            back.className = "tile-face tile-back";

            card.appendChild(front);
            card.appendChild(back);
            container.appendChild(card);
            boardEl.appendChild(container);

            tileElements[r][c] = { card, back };
        }

        // Row Clue Card
        const rowClue = currentGameState.clues[0][r];
        const rowClueEl = document.createElement("div");
        rowClueEl.className = "clue-card";
        rowClueEl.innerHTML = `
            <div class="clue-row pts"><span>${rowClue[1]}</span></div>
            <div class="clue-row">
                <img src="${VOLTORB_SPRITE_URL}" class="clue-voltorb-icon" alt="Voltorb">
                <span style="color: #fc8181">${rowClue[0]}</span>
            </div>
        `;
        boardEl.appendChild(rowClueEl);
    }

    // Column Clue Cards
    for (let c = 0; c < 5; c++) {
        const colClue = currentGameState.clues[1][c];
        const colClueEl = document.createElement("div");
        colClueEl.className = "clue-card";
        colClueEl.innerHTML = `
            <div class="clue-row pts"><span>${colClue[1]}</span></div>
            <div class="clue-row">
                <img src="${VOLTORB_SPRITE_URL}" class="clue-voltorb-icon" alt="Voltorb">
                <span style="color: #fc8181">${colClue[0]}</span>
            </div>
        `;
        boardEl.appendChild(colClueEl);
    }
}

function render() {
    if (!currentGameState) return;

    // Update Header Displays
    document.getElementById("level-display").innerText = currentGameState.level;
    document.getElementById("coins-display").innerText = currentGameState.bankedCoins;
    document.getElementById("payout-display").innerText = currentGameState.payout;
    document.getElementById("status-message").innerText = currentGameState.status;

    const messageEl = document.getElementById("status-message");
    const resetBtn = document.getElementById("btn-reset");

    if (currentGameState.status === "BUST") {
        messageEl.innerText = `BUST! Dropped to Level ${currentGameState.level}`;
        resetBtn.innerText = "Try Again";
    } else if (currentGameState.status === "WON") {
        messageEl.innerText = `CLEARED! Promoted to Level ${currentGameState.level}!`;
        resetBtn.innerText = "Next Level";
    } else {
        messageEl.innerText = "";
        resetBtn.innerText = "New Round";
    }

    for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
            const tileVal = currentGameState.grid[r][c];
            const { card, back } = tileElements[r][c];

            if (tileVal !== null && !card.classList.contains("flipped")) {
                if (tileVal === 0) {
                    back.className = "tile-face tile-back voltorb";
                    back.innerHTML = `<img src="${VOLTORB_SPRITE_URL}" class="voltorb-sprite" alt="Voltorb">`;
                } else {
                    back.className = `tile-face tile-back mult-${tileVal}`;
                    back.innerText = `${tileVal}`;
                }
                card.classList.add("flipped");
            }
        }
    }
}

document.getElementById("btn-reset").addEventListener("click", startNewGame);
startNewGame();