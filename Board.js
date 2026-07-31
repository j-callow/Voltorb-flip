// Level presets: Defines how many Voltorbs, 2s, and 3s spawn on a 5x5 board.
// Remaining tiles default to 1s.
// Board setup configurations for Levels 1 to 7
// Format: { voltorbs, twos, threes }
const LEVEL_CONFIGS = {
    1: [
        { voltorbs: 6, twos: 3, threes: 1 },
        { voltorbs: 6, twos: 2, threes: 2 },
        { voltorbs: 6, twos: 4, threes: 0 }
    ],
    2: [
        { voltorbs: 7, twos: 4, threes: 1 },
        { voltorbs: 7, twos: 2, threes: 3 },
        { voltorbs: 7, twos: 5, threes: 0 }
    ],
    3: [
        { voltorbs: 8, twos: 3, threes: 3 },
        { voltorbs: 8, twos: 5, threes: 2 },
        { voltorbs: 8, twos: 2, threes: 4 }
    ],
    4: [
        { voltorbs: 8, twos: 6, threes: 2 },
        { voltorbs: 8, twos: 3, threes: 4 },
        { voltorbs: 10, twos: 3, threes: 4 }
    ],
    5: [
        { voltorbs: 10, twos: 5, threes: 3 },
        { voltorbs: 10, twos: 2, threes: 5 },
        { voltorbs: 10, twos: 7, threes: 1 }
    ],
    6: [
        { voltorbs: 10, twos: 4, threes: 5 },
        { voltorbs: 10, twos: 6, threes: 4 },
        { voltorbs: 10, twos: 3, threes: 6 }
    ],
    7: [
        { voltorbs: 10, twos: 7, threes: 4 },
        { voltorbs: 10, twos: 5, threes: 5 },
        { voltorbs: 10, twos: 2, threes: 7 }
    ]
};

function generateBoard(level = 1){

    const options = LEVEL_CONFIGS[level];
    const config = options[Math.floor(Math.random() * options.length)];
    //Initialise grid
    const squares = [];

    //Add Voltorbs
    for (let i = 0; i < config.voltorbs; i++) {
        squares.push(0);
    }

    //Add Twos
    for (let i = 0; i < config.twos; i++) {
        squares.push(2);
    }

    //Add Threes
    for (let i = 0; i < config.threes; i++) {
        squares.push(3);
    }

    //Fill blanks with ones
    while (squares.length < 25){
        squares.push(1);
    }

    //Fisher-Yates shuffle
    for (let i = 24; i >=0; i--) {
        let placeholder = squares[i];
        let hit = Math.floor(Math.random()*(i+1));
        squares[i] = squares[hit];
        squares[hit] = placeholder;
    }

    //Reformat as matrix
    const grid = []
    for (let i = 0; i < 5; i++) {
        grid.push(squares.splice(0,5))
    }
    //Returns the grid and the number of multipliers on the board
    return [grid, config.twos + config.threes]


}

function initRevealedMatrix(){
    return[[false, false, false, false, false],
           [false, false, false, false, false],
           [false, false, false, false, false],
           [false, false, false, false, false],
           [false, false, false, false, false],
    ]
}

function calculateClues(grid) {

    //Initialise clue arrays
    let rowClues = [];
    let colClues = [];
    for (let i = 0; i < 5; i++) {
        rowClues.push([0,0]);
        colClues.push([0,0]);
    }

    // Generate row clues
    for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 5; col++){
            let currentSquare = grid[row][col]
            if (currentSquare == 0) {
                colClues[col][0]+=1;
                rowClues[row][0]+=1;

            }
            else{
                colClues[col][1] += currentSquare;
                rowClues[row][1] += currentSquare;
            }

        }

    }
    return [rowClues, colClues]
}

export class Board{
    constructor(level = 1) {
        this.level = Math.min(Math.max(level, 1), 7);
        let init = generateBoard(level);
        this.grid = init[0];
        this.remainingMultipliers = init[1];
        this.clues = calculateClues(this.grid);
        this.revealed = initRevealedMatrix();
        this.revealedCount = 0
        this.currentPayout = 1;
        this.status = "PLAYING"; // "PLAYING", "WON", "BUST";



    }

    getPublicState(){

        //Creates the public grid. Revealed squares are shown, unrevealed squares are hidden
        const publicGrid = []
        for (let row = 0; row < 5; row++) {
            publicGrid.push(this.grid[row].map((val, col) => {return this.revealed[row][col] ? val : null}));
        }

        //Return public details
        return {
            grid: publicGrid,
            clues: this.clues,
            payout: this.currentPayout,
            status: this.status,
            level: this.level
        }
    }
    dropOnLoss(){
        return Math.max(1, Math.min(this.level, this.revealedCount));
    }
    revealAll(){
        for (let i = 0; i < 5; i++) {
            for (let j = 0; j < 5; j++) {
                this.revealed[i][j] = true
            }
        }
    }
    //Flips a tile on the board and handles results
    flipTile(row, col){

        //Ensure action is valid
        if (this.status !== "PLAYING") return { error: "Game already finished" };
        if (this.revealed[row][col]) return { error: "Tile already revealed" };

        //Reveal and get tile
        this.revealed[row][col] = true;
        let revealedTile = this.grid[row][col];
        this.revealedCount++;

        //Bust if voltorb
        if (revealedTile == 0) {
            this.currentPayout = 0
            this.status = "BUST";
            this.dropOnLoss();
            this.revealAll();
        }

        //Multiply if multiplier
        else if (revealedTile > 1){
            this.currentPayout *= revealedTile;
            this.remainingMultipliers -= 1;
            if (this.remainingMultipliers <=0){
                this.status = "WON"
                this.revealAll()
            }

        }

        //Return
        return true;
    }


}