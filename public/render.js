// Connect to the backend server
const socket = io();

// Stores DOM node references for tiles
const tileElements = Array(5).fill(null).map(() => Array(5));

let currentGameState = null;
let isDomBuilt = false;

const VOLTORB_SPRITE_URL = "/sprites/Voltorb.png";
const TILE_PATTERN_URL = "/sprites/tilePattern.png"

// Retrieve existing Session ID or create a new unique token
let sessionId = localStorage.getItem('voltorb_session_id');
if (!sessionId) {
    sessionId = 'sess_' + Math.random().toString(36).substring(2, 9) + Date.now();
    localStorage.setItem('voltorb_session_id', sessionId);
}

//Retrieve stored name, if it exists
let storedName = localStorage.getItem('voltorb_player_name') || "";

// ====================================================
// 1. SOCKET LISTENERS & HANDLERS
// ====================================================

socket.on('connect', () => {
    socket.emit('init_session', { sessionId, playerName: storedName });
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
socket.on('leaderboard_update', (leaderboard) => {
    const listEl = document.getElementById("leaderboard-list");
    if (!listEl) return;

    if (leaderboard.length === 0) {
        listEl.innerHTML = `<li style="list-style:none; color:#000000;">No scores yet! Finish a game to rank.</li>`;
        return;
    }

    listEl.innerHTML = leaderboard.map(entry => `
        <li>
            <strong>${entry.name}</strong> - 
            <span style="color:#f6e05e">${entry.coins} coins</span> 
            <small style="color:#a0aec0">(Lvl ${entry.level})</small>
        </li>
    `).join('');
});

// Handler for submitting initials
function submitInitials() {
    const input = document.getElementById("initials-input");
    if (!input) return;

    let initials = input.value.trim().toUpperCase() || "AAA";
    localStorage.setItem('voltorb_player_name', initials);

    socket.emit('submit_initials', { initials });

    // Hide modal
    document.getElementById("arcade-modal")?.classList.add("hidden");
}

function startNewGame() {
    isDomBuilt = false; // Trigger DOM rebuild on new game
    socket.emit('start_game'); // Request Level 1 game
}
function nextGame(){
    isDomBuilt = false
    socket.emit("game_reset")
}

function savePlayerName() {
    const nameInput = document.getElementById("name-input");
    if (!nameInput) return;

    const newName = nameInput.value.trim();
    if (newName) {
        storedName = newName;
        localStorage.setItem('voltorb_player_name', newName);
        socket.emit('set_name', { name: newName });
    }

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
            front.innerHTML = `<img src="${TILE_PATTERN_URL}" class="tile-sprite" alt="Tile">`;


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
        rowClueEl.classList.add("clue"+r.toString());
        rowClueEl.innerHTML = `
            <div class="clue-row pts"><span></span><span>${rowClue[1]}</span></div>
            <div class="clue-row">
                <img src="${VOLTORB_SPRITE_URL}" class="clue-voltorb-icon" alt="Voltorb">
                <span>${rowClue[0]}</span>
            </div>
        `;
        boardEl.appendChild(rowClueEl);
    }

    // Column Clue Cards
    for (let c = 0; c < 5; c++) {
        const colClue = currentGameState.clues[1][c];
        const colClueEl = document.createElement("div");
        colClueEl.className = "clue-card";
        colClueEl.classList.add("clue"+c.toString());
        colClueEl.innerHTML = `
            <div class="clue-row pts"><span></span><span>${colClue[1]}</span></div>
            <div class="clue-row">
                <img src="${VOLTORB_SPRITE_URL}" class="clue-voltorb-icon" alt="Voltorb">
                <span>${colClue[0]}</span>
            </div>
        `;
        boardEl.appendChild(colClueEl);
    }
}

function render() {
    if (!currentGameState) return;

    // Show Arcade Modal on Timeout if awaiting initials
    const modalEl = document.getElementById("arcade-modal");
    const modalScoreEl = document.getElementById("modal-score");
    const timerEl = document.getElementById("timer-display");
    if (currentGameState.isTimeout && currentGameState.awaitingInitials && modalEl) {
        modalEl.classList.remove("hidden");
        if (modalScoreEl) modalScoreEl.innerText = currentGameState.finalCoins;

        const initialsInput = document.getElementById("initials-input");
        if (initialsInput) {
            if (storedName) initialsInput.value = storedName.slice(0, 3);
            initialsInput.focus();
        }
    } else if (modalEl) {
        modalEl.classList.add("hidden");
    }

    // Update Header Displays
    document.getElementById("level-display").innerText = currentGameState.level;
    document.getElementById("coins-display").innerText = currentGameState.bankedCoins;
    document.getElementById("timer-display").innerText = currentGameState.timeLeft;

    document.getElementById("payout-display").innerText = currentGameState.payout;
    document.getElementById("status-message").innerText = currentGameState.status;
    modalScoreEl.innerText = currentGameState.finalCoins;
    timerEl.innerText = currentGameState.timeLeft;
    const messageEl = document.getElementById("status-message");
    const resetBtn = document.getElementById("btn-reset");
    if (timerEl) {
        timerEl.innerText = `${currentGameState.timeLeft}s`;
        timerEl.style.color = currentGameState.timeLeft <= 10 ? "#fc8181" : "#f6e05e";
    }
    if (currentGameState.status === "BUST") {
        messageEl.style.color = "#fc8181"
        messageEl.innerText = `BUST! Dropped to Level ${currentGameState.level}`;
        resetBtn.innerText = "Try Again";
    } else if (currentGameState.status === "WON") {
        messageEl.style.color = "#f6e05e"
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
// Bind Submit Button & Keypress Listener
document.getElementById("btn-submit-initials")?.addEventListener("click", submitInitials);

document.getElementById("initials-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitInitials();
});

// Restrict input to 3 uppercase alphanumeric characters
document.getElementById("initials-input")?.addEventListener("input", (e) => {
    e.target.value = e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3);
});
document.getElementById("btn-reset").addEventListener("click", nextGame);
document.getElementById("btn-save-name")?.addEventListener("click", savePlayerName);