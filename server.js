const express = require("express");
const cors = require("cors");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const http = require("http");
const path = require("path");
const fs = require("fs");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*"
    }
});

const PORT = 3000;
const JWT_SECRET = "ABY_GMUSIC_SECRET_2026";

// ================================
// FOLDERY
// ================================

const uploadsFolder = path.join(__dirname, "uploads");
const musicFolder = path.join(uploadsFolder, "music");
const coversFolder = path.join(uploadsFolder, "covers");

if (!fs.existsSync(uploadsFolder)) {
    fs.mkdirSync(uploadsFolder);
}

if (!fs.existsSync(musicFolder)) {
    fs.mkdirSync(musicFolder);
}

if (!fs.existsSync(coversFolder)) {
    fs.mkdirSync(coversFolder);
}

// ================================
// BAZA DANYCH
// ================================

const databasePath = path.join(__dirname, "database.json");

if (!fs.existsSync(databasePath)) {
    fs.writeFileSync(
        databasePath,
        JSON.stringify(
            {
                users: [],
                songs: [],
                comments: []
            },
            null,
            2
        )
    );
}

function getDatabase() {
    try {
        return JSON.parse(fs.readFileSync(databasePath, "utf8"));
    } catch (error) {
        return {
            users: [],
            songs: [],
            comments: []
        };
    }
}

function saveDatabase(database) {
    fs.writeFileSync(
        databasePath,
        JSON.stringify(database, null, 2)
    );
}

// ================================
// MIDDLEWARE
// ================================

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/uploads", express.static(uploadsFolder));

app.use(express.static(path.join(__dirname, "public")));

// ================================
// MULTER - MP3
// ================================

const musicStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, musicFolder);
    },

    filename: function (req, file, cb) {
        const extension = path.extname(file.originalname);
        const filename =
            Date.now() +
            "-" +
            Math.random().toString(36).substring(2, 10) +
            extension;

        cb(null, filename);
    }
});

const uploadMusic = multer({
    storage: musicStorage,

    limits: {
        fileSize: 100 * 1024 * 1024
    },

    fileFilter: function (req, file, cb) {
        const allowed = [
            "audio/mpeg",
            "audio/mp3",
            "audio/wav",
            "audio/ogg"
        ];

        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Dozwolone są tylko pliki muzyczne."));
        }
    }
});

// ================================
// MULTER - OKŁADKI
// ================================

const coverStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, coversFolder);
    },

    filename: function (req, file, cb) {
        const extension = path.extname(file.originalname);

        const filename =
            Date.now() +
            "-" +
            Math.random().toString(36).substring(2, 10) +
            extension;

        cb(null, filename);
    }
});

const uploadCover = multer({
    storage: coverStorage,

    limits: {
        fileSize: 10 * 1024 * 1024
    },

    fileFilter: function (req, file, cb) {
        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif"
        ];

        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(null, false);
        }
    }
});

// ================================
// JWT
// ================================

function createToken(user) {
    return jwt.sign(
        {
            id: user.id,
            username: user.username
        },
        JWT_SECRET,
        {
            expiresIn: "7d"
        }
    );
}

function authenticate(req, res, next) {
    const header = req.headers.authorization;

    if (!header) {
        return res.status(401).json({
            success: false,
            message: "Brak autoryzacji."
        });
    }

    const token = header.split(" ")[1];

    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Brak tokenu."
        });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);

        req.user = decoded;

        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Token jest nieprawidłowy lub wygasł."
        });
    }
}

// ================================
// STRONA GŁÓWNA
// ================================

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ================================
// REJESTRACJA
// ================================

app.post("/api/register", async (req, res) => {
    try {
        const {
            username,
            email,
            password
        } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Wypełnij wszystkie pola."
            });
        }

        if (username.length < 3) {
            return res.status(400).json({
                success: false,
                message: "Nazwa użytkownika musi mieć minimum 3 znaki."
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Hasło musi mieć minimum 6 znaków."
            });
        }

        const database = getDatabase();

        const existingUsername = database.users.find(
            user =>
                user.username.toLowerCase() ===
                username.toLowerCase()
        );

        if (existingUsername) {
            return res.status(409).json({
                success: false,
                message: "Ta nazwa użytkownika jest już zajęta."
            });
        }

        const existingEmail = database.users.find(
            user =>
                user.email.toLowerCase() ===
                email.toLowerCase()
        );

        if (existingEmail) {
            return res.status(409).json({
                success: false,
                message: "Ten email jest już używany."
            });
        }

        const hashedPassword = await bcrypt.hash(
            password,
            10
        );

        const user = {
            id: Date.now().toString(),
            username,
            email,
            password: hashedPassword,
            avatar: null,
            createdAt: new Date().toISOString()
        };

        database.users.push(user);

        saveDatabase(database);

        const token = createToken(user);

        res.json({
            success: true,
            message: "Konto zostało utworzone.",
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                avatar: user.avatar
            }
        });
    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Wystąpił błąd serwera."
        });
    }
});

// ================================
// LOGOWANIE
// ================================

app.post("/api/login", async (req, res) => {
    try {
        const {
            email,
            password
        } = req.body;

        const database = getDatabase();

        const user = database.users.find(
            user =>
                user.email.toLowerCase() ===
                String(email).toLowerCase()
        );

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Nieprawidłowy email lub hasło."
            });
        }

        const passwordCorrect =
            await bcrypt.compare(
                password,
                user.password
            );

        if (!passwordCorrect) {
            return res.status(401).json({
                success: false,
                message: "Nieprawidłowy email lub hasło."
            });
        }

        const token = createToken(user);

        res.json({
            success: true,
            message: "Zalogowano.",
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                avatar: user.avatar
            }
        });
    } catch (error) {
        console.error(error);

        res.status(500).json({
            success: false,
            message: "Błąd logowania."
        });
    }
});

// ================================
// INFORMACJE O UŻYTKOWNIKU
// ================================

app.get("/api/me", authenticate, (req, res) => {
    const database = getDatabase();

    const user = database.users.find(
        user => user.id === req.user.id
    );

    if (!user) {
        return res.status(404).json({
            success: false,
            message: "Nie znaleziono użytkownika."
        });
    }

    res.json({
        success: true,
        user: {
            id: user.id,
            username: user.username,
            email: user.email,
            avatar: user.avatar,
            createdAt: user.createdAt
        }
    });
});

// ================================
// LISTA UTWORÓW
// ================================

app.get("/api/songs", (req, res) => {
    const database = getDatabase();

    const search = String(
        req.query.search || ""
    ).toLowerCase();

    let songs = database.songs;

    if (search) {
        songs = songs.filter(song =>
            song.title.toLowerCase().includes(search) ||
            song.artist.toLowerCase().includes(search)
        );
    }

    songs = songs.map(song => ({
        ...song,
        commentsCount: database.comments.filter(
            comment =>
                comment.songId === song.id
        ).length
    }));

    songs.reverse();

    res.json({
        success: true,
        songs
    });
});

// ================================
// DODAWANIE UTWORU
// ================================

app.post(
    "/api/songs",
    authenticate,
    uploadMusic.single("music"),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Nie wybrano pliku muzycznego."
                });
            }

            const database = getDatabase();

            let coverUrl = null;

            if (req.body.coverUrl) {
                coverUrl = req.body.coverUrl;
            }

            const song = {
                id: Date.now().toString(),

                title:
                    req.body.title ||
                    "Bez tytułu",

                artist:
                    req.body.artist ||
                    req.user.username,

                description:
                    req.body.description ||
                    "",

                genre:
                    req.body.genre ||
                    "Inne",

                filename: req.file.filename,

                musicUrl:
                    "/uploads/music/" +
                    req.file.filename,

                coverUrl,

                username:
                    req.user.username,

                userId:
                    req.user.id,

                plays: 0,

                likes: [],

                createdAt:
                    new Date().toISOString()
            };

            database.songs.push(song);

            saveDatabase(database);

            res.json({
                success: true,
                message: "Utwór został dodany.",
                song
            });
        } catch (error) {
            console.error(error);

            res.status(500).json({
                success: false,
                message: "Nie udało się dodać utworu."
            });
        }
    }
);

// ================================
// USUWANIE UTWORU
// ================================

app.delete(
    "/api/songs/:id",
    authenticate,
    (req, res) => {
        const database = getDatabase();

        const songIndex =
            database.songs.findIndex(
                song =>
                    song.id === req.params.id
            );

        if (songIndex === -1) {
            return res.status(404).json({
                success: false,
                message: "Nie znaleziono utworu."
            });
        }

        const song =
            database.songs[songIndex];

        if (song.userId !== req.user.id) {
            return res.status(403).json({
                success: false,
                message:
                    "Możesz usuwać tylko swoje utwory."
            });
        }

        const musicPath =
            path.join(
                musicFolder,
                song.filename
            );

        if (fs.existsSync(musicPath)) {
            fs.unlinkSync(musicPath);
        }

        database.songs.splice(
            songIndex,
            1
        );

        database.comments =
            database.comments.filter(
                comment =>
                    comment.songId !==
                    song.id
            );

        saveDatabase(database);

        res.json({
            success: true,
            message: "Utwór został usunięty."
        });
    }
);

// ================================
// ODTWORZENIA
// ================================

app.post(
    "/api/songs/:id/play",
    (req, res) => {
        const database = getDatabase();

        const song =
            database.songs.find(
                song =>
                    song.id ===
                    req.params.id
            );

        if (!song) {
            return res.status(404).json({
                success: false
            });
        }

        song.plays++;

        saveDatabase(database);

        res.json({
            success: true,
            plays: song.plays
        });
    }
);

// ================================
// LIKE / UNLIKE
// ================================

app.post(
    "/api/songs/:id/like",
    authenticate,
    (req, res) => {
        const database = getDatabase();

        const song =
            database.songs.find(
                song =>
                    song.id ===
                    req.params.id
            );

        if (!song) {
            return res.status(404).json({
                success: false,
                message: "Nie znaleziono utworu."
            });
        }

        if (!song.likes) {
            song.likes = [];
        }

        const index =
            song.likes.indexOf(
                req.user.id
            );

        if (index === -1) {
            song.likes.push(
                req.user.id
            );
        } else {
            song.likes.splice(
                index,
                1
            );
        }

        saveDatabase(database);

        res.json({
            success: true,
            likes: song.likes.length,
            liked: index === -1
        });
    }
);

// ================================
// KOMENTARZE
// ================================

app.get(
    "/api/songs/:id/comments",
    (req, res) => {
        const database = getDatabase();

        const comments =
            database.comments
                .filter(
                    comment =>
                        comment.songId ===
                        req.params.id
                )
                .sort(
                    (a, b) =>
                        new Date(a.createdAt) -
                        new Date(b.createdAt)
                );

        res.json({
            success: true,
            comments
        });
    }
);

app.post(
    "/api/songs/:id/comments",
    authenticate,
    (req, res) => {
        const text =
            String(
                req.body.text || ""
            ).trim();

        if (!text) {
            return res.status(400).json({
                success: false,
                message:
                    "Komentarz nie może być pusty."
            });
        }

        if (text.length > 500) {
            return res.status(400).json({
                success: false,
                message:
                    "Komentarz może mieć maksymalnie 500 znaków."
            });
        }

        const database = getDatabase();

        const song =
            database.songs.find(
                song =>
                    song.id ===
                    req.params.id
            );

        if (!song) {
            return res.status(404).json({
                success: false,
                message: "Nie znaleziono utworu."
            });
        }

        const comment = {
            id: Date.now().toString(),

            songId:
                req.params.id,

            userId:
                req.user.id,

            username:
                req.user.username,

            text,

            createdAt:
                new Date().toISOString()
        };

        database.comments.push(
            comment
        );

        saveDatabase(database);

        res.json({
            success: true,
            comment
        });
    }
);

// ================================
// USUWANIE KOMENTARZA
// ================================

app.delete(
    "/api/comments/:id",
    authenticate,
    (req, res) => {
        const database = getDatabase();

        const index =
            database.comments.findIndex(
                comment =>
                    comment.id ===
                    req.params.id
            );

        if (index === -1) {
            return res.status(404).json({
                success: false,
                message:
                    "Nie znaleziono komentarza."
            });
        }

        const comment =
            database.comments[index];

        if (
            comment.userId !==
            req.user.id
        ) {
            return res.status(403).json({
                success: false,
                message:
                    "Nie możesz usunąć tego komentarza."
            });
        }

        database.comments.splice(
            index,
            1
        );

        saveDatabase(database);

        res.json({
            success: true,
            message:
                "Komentarz został usunięty."
        });
    }
);

// ================================
// PROFIL UŻYTKOWNIKA
// ================================

app.get(
    "/api/users/:username",
    (req, res) => {
        const database = getDatabase();

        const user =
            database.users.find(
                user =>
                    user.username.toLowerCase() ===
                    req.params.username.toLowerCase()
            );

        if (!user) {
            return res.status(404).json({
                success: false,
                message:
                    "Nie znaleziono użytkownika."
            });
        }

        const songs =
            database.songs.filter(
                song =>
                    song.userId ===
                    user.id
            );

        res.json({
            success: true,

            user: {
                id: user.id,
                username: user.username,
                avatar: user.avatar,
                createdAt: user.createdAt
            },

            songs
        });
    }
);

// ================================
// CZAT
// ================================

const chatMessages = [];

io.on("connection", socket => {
    console.log(
        "Połączono z czatem:",
        socket.id
    );

    socket.emit(
        "chatHistory",
        chatMessages.slice(-100)
    );

    socket.on(
        "joinChat",
        username => {
            socket.username =
                username ||
                "Gość";

            socket.broadcast.emit(
                "systemMessage",
                {
                    text:
                        `${socket.username} dołączył do czatu.`
                }
            );
        }
    );

    socket.on(
        "chatMessage",
        message => {
            if (
                typeof message !==
                "string"
            ) {
                return;
            }

            const text =
                message.trim();

            if (!text) {
                return;
            }

            if (text.length > 500) {
                return;
            }

            const chatMessage = {
                username:
                    socket.username ||
                    "Gość",

                text,

                createdAt:
                    new Date().toISOString()
            };

            chatMessages.push(
                chatMessage
            );

            if (
                chatMessages.length >
                500
            ) {
                chatMessages.shift();
            }

            io.emit(
                "chatMessage",
                chatMessage
            );
        }
    );

    socket.on(
        "disconnect",
        () => {
            if (socket.username) {
                socket.broadcast.emit(
                    "systemMessage",
                    {
                        text:
                            `${socket.username} opuścił czat.`
                    }
                );
            }

            console.log(
                "Rozłączono:",
                socket.id
            );
        }
    );
});

// ================================
// OBSŁUGA BŁĘDÓW UPLOADU
// ================================

app.use(
    (error, req, res, next) => {
        console.error(error);

        if (
            error instanceof
            multer.MulterError
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Błąd podczas przesyłania pliku."
            });
        }

        res.status(500).json({
            success: false,
            message:
                error.message ||
                "Wystąpił błąd serwera."
        });
    }
);

// ================================
// START SERWERA
// ================================

server.listen(
    PORT,
    "0.0.0.0",
    () => {
        console.log("");
        console.log(
            "===================================="
        );
        console.log(
            "       ABY Gmusic"
        );
        console.log(
            "===================================="
        );
        console.log(
            `Serwer działa na porcie ${PORT}`
        );
        console.log(
            `http://localhost:${PORT}`
        );
        console.log(
            "===================================="
        );
        console.log("");
    }
);