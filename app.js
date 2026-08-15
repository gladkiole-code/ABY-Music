/* =========================================================
   ABY GMUSIC
   app.js
   Główna logika strony
   ========================================================= */

"use strict";


/* =========================================================
   KONFIGURACJA
   ========================================================= */

const API = "/api";


/* =========================================================
   POMOCNICZE
   ========================================================= */

function getToken() {
    return (
        localStorage.getItem("abyGmusicToken") ||
        sessionStorage.getItem("abyGmusicToken") ||
        ""
    );
}


function getUser() {
    try {
        const user =
            localStorage.getItem("abyGmusicUser");

        return user ? JSON.parse(user) : null;

    } catch {
        return null;
    }
}


function escapeHTML(value) {

    if (value === null || value === undefined) {
        return "";
    }

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


function formatDate(date) {

    if (!date) {
        return "";
    }

    const d = new Date(date);

    if (Number.isNaN(d.getTime())) {
        return "";
    }

    return d.toLocaleDateString("pl-PL", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });
}


function formatDuration(seconds) {

    if (!seconds || Number.isNaN(Number(seconds))) {
        return "0:00";
    }

    seconds = Math.floor(Number(seconds));

    const minutes =
        Math.floor(seconds / 60);

    const secs =
        seconds % 60;

    return (
        minutes +
        ":" +
        String(secs).padStart(2, "0")
    );
}


/* =========================================================
   TOAST
   ========================================================= */

function showToast(message, type = "success") {

    let container =
        document.getElementById(
            "toastContainer"
        );

    if (!container) {

        container =
            document.createElement("div");

        container.id =
            "toastContainer";

        container.className =
            "toast-container";

        document.body.appendChild(
            container
        );
    }


    const toast =
        document.createElement("div");

    toast.className =
        "toast " + type;

    toast.textContent =
        message;

    container.appendChild(
        toast
    );


    setTimeout(() => {

        toast.remove();

    }, 3500);
}


/* =========================================================
   API REQUEST
   ========================================================= */

async function apiRequest(
    endpoint,
    options = {}
) {

    const headers = {
        ...(options.headers || {})
    };


    if (
        options.body &&
        !(options.body instanceof FormData)
    ) {

        headers["Content-Type"] =
            "application/json";
    }


    const token =
        getToken();


    if (token) {

        headers["Authorization"] =
            `Bearer ${token}`;
    }


    const response =
        await fetch(
            API + endpoint,
            {
                ...options,
                headers
            }
        );


    let data = null;


    try {

        data =
            await response.json();

    } catch {

        data = {};
    }


    if (
        response.status === 401 ||
        response.status === 403
    ) {

        if (
            endpoint !== "/login" &&
            endpoint !== "/register"
        ) {

            logout(false);

            throw new Error(
                "Sesja wygasła. Zaloguj się ponownie."
            );
        }
    }


    if (!response.ok) {

        throw new Error(
            data.message ||
            "Wystąpił błąd serwera."
        );
    }


    return data;
}


/* =========================================================
   ELEMENTY DOM
   ========================================================= */

const songsGrid =
    document.getElementById(
        "songsGrid"
    );

const searchInput =
    document.getElementById(
        "searchInput"
    );

const searchButton =
    document.getElementById(
        "searchButton"
    );

const sortSelect =
    document.getElementById(
        "sortSelect"
    );

const player =
    document.getElementById(
        "audioPlayer"
    );

const playerTitle =
    document.getElementById(
        "playerTitle"
    );

const playerArtist =
    document.getElementById(
        "playerArtist"
    );

const playerCover =
    document.getElementById(
        "playerCover"
    );

const playButton =
    document.getElementById(
        "playButton"
    );

const progressBar =
    document.getElementById(
        "progressBar"
    );

const currentTime =
    document.getElementById(
        "currentTime"
    );

const duration =
    document.getElementById(
        "duration"
    );

const volume =
    document.getElementById(
        "volume"
    );


/* =========================================================
   STAN APLIKACJI
   ========================================================= */

let songs = [];

let currentSong = null;

let currentSearch = "";

let isPlaying = false;


/* =========================================================
   ŁADOWANIE PIOSENEK
   ========================================================= */

async function loadSongs() {

    if (!songsGrid) {
        return;
    }


    songsGrid.innerHTML = `
        <div class="loading">
            <div class="spinner"></div>
            <p>Ładowanie muzyki...</p>
        </div>
    `;


    try {

        const data =
            await apiRequest(
                "/songs"
            );


        songs =
            Array.isArray(data)
                ? data
                : data.songs || [];


        updateStats();

        renderSongs();

    } catch (error) {

        console.error(error);

        songsGrid.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">⚠️</div>

                <h3>Nie udało się załadować muzyki</h3>

                <p>
                    Sprawdź, czy serwer ABY Gmusic jest uruchomiony.
                </p>

                <button
                    class="primary-button"
                    onclick="loadSongs()"
                >
                    🔄 Spróbuj ponownie
                </button>
            </div>
        `;
    }
}


/* =========================================================
   RENDEROWANIE PIOSENEK
   ========================================================= */

function renderSongs() {

    if (!songsGrid) {
        return;
    }


    let result =
        [...songs];


    /* WYSZUKIWANIE */

    if (currentSearch) {

        const query =
            currentSearch.toLowerCase();


        result =
            result.filter(song => {

                return (
                    String(
                        song.title || ""
                    )
                    .toLowerCase()
                    .includes(query)

                    ||

                    String(
                        song.artist || ""
                    )
                    .toLowerCase()
                    .includes(query)

                    ||

                    String(
                        song.genre || ""
                    )
                    .toLowerCase()
                    .includes(query)
                );

            });
    }


    /* SORTOWANIE */

    const sort =
        sortSelect
            ? sortSelect.value
            : "newest";


    if (sort === "newest") {

        result.sort(
            (a, b) =>
                new Date(
                    b.createdAt || 0
                ) -
                new Date(
                    a.createdAt || 0
                )
        );

    }


    if (sort === "oldest") {

        result.sort(
            (a, b) =>
                new Date(
                    a.createdAt || 0
                ) -
                new Date(
                    b.createdAt || 0
                )
        );

    }


    if (sort === "title") {

        result.sort(
            (a, b) =>
                String(
                    a.title || ""
                ).localeCompare(
                    String(
                        b.title || ""
                    ),
                    "pl"
                )
        );
    }


    if (sort === "popular") {

        result.sort(
            (a, b) =>
                Number(
                    b.plays || 0
                ) -
                Number(
                    a.plays || 0
                )
        );
    }


    if (!result.length) {

        songsGrid.innerHTML = `
            <div class="empty-state">

                <div class="empty-icon">
                    🎵
                </div>

                <h3>
                    Nie znaleziono muzyki
                </h3>

                <p>
                    Spróbuj innej frazy wyszukiwania.
                </p>

            </div>
        `;

        return;
    }


    songsGrid.innerHTML =
        result.map(
            createSongCard
        ).join("");
}


/* =========================================================
   KARTA PIOSENKI
   ========================================================= */

function createSongCard(song) {

    const id =
        escapeHTML(song.id);


    const title =
        escapeHTML(
            song.title ||
            "Bez tytułu"
        );


    const artist =
        escapeHTML(
            song.artist ||
            "Nieznany artysta"
        );


    const cover =
        song.coverUrl
            ? `
                <img
                    src="${escapeHTML(
                        song.coverUrl
                    )}"
                    alt="${title}"
                    loading="lazy"
                >
              `
            : "🎵";


    return `
        <article
            class="song-card"
            data-song-id="${id}"
        >

            <div
                class="song-cover"
                onclick="openSong('${id}')"
            >

                ${cover}

                <button
                    class="song-play"
                    onclick="event.stopPropagation(); playSongById('${id}')"
                    aria-label="Odtwórz"
                >
                    ▶
                </button>

            </div>


            <div class="song-content">

                <div
                    class="song-title"
                    title="${title}"
                >
                    ${title}
                </div>

                <div
                    class="song-artist"
                    title="${artist}"
                >
                    ${artist}
                </div>


                <div class="song-bottom">

                    <span>
                        ${Number(
                            song.plays || 0
                        )} odtw.
                    </span>


                    <div class="song-actions">

                        <button
                            class="song-action"
                            onclick="openSong('${id}')"
                            title="Szczegóły"
                        >
                            ℹ️
                        </button>

                        <button
                            class="song-action"
                            onclick="deleteSong('${id}')"
                            title="Usuń"
                        >
                            🗑️
                        </button>

                    </div>

                </div>

            </div>

        </article>
    `;
}


/* =========================================================
   ODTWARZANIE
   ========================================================= */

async function playSongById(id) {

    const song =
        songs.find(
            item =>
                String(item.id) ===
                String(id)
        );


    if (!song) {

        showToast(
            "Nie znaleziono utworu.",
            "error"
        );

        return;
    }


    playSong(song);
}


async function playSong(song) {

    if (!player) {

        showToast(
            "Odtwarzacz nie jest dostępny.",
            "error"
        );

        return;
    }


    currentSong =
        song;


    player.src =
        song.audioUrl ||
        song.url ||
        "";


    if (!player.src) {

        showToast(
            "Ten utwór nie ma pliku audio.",
            "error"
        );

        return;
    }


    if (playerTitle) {

        playerTitle.textContent =
            song.title ||
            "Bez tytułu";
    }


    if (playerArtist) {

        playerArtist.textContent =
            song.artist ||
            "Nieznany artysta";
    }


    if (playerCover) {

        playerCover.innerHTML =
            song.coverUrl
                ? `
                    <img
                        src="${escapeHTML(
                            song.coverUrl
                        )}"
                        alt=""
                    >
                  `
                : "🎵";
    }


    try {

        await player.play();

        isPlaying = true;

        updatePlayButton();


        try {

            await apiRequest(
                `/songs/${encodeURIComponent(
                    song.id
                )}/play`,
                {
                    method: "POST"
                }
            );

        } catch {
            // Licznik odtworzeń
            // nie powinien zatrzymać muzyki.
        }


    } catch (error) {

        console.error(error);

        showToast(
            "Nie udało się odtworzyć utworu.",
            "error"
        );
    }
}


/* =========================================================
   PLAY / PAUSE
   ========================================================= */

async function togglePlay() {

    if (!player) {
        return;
    }


    if (!currentSong) {

        if (songs.length) {

            await playSong(
                songs[0]
            );

        } else {

            showToast(
                "Najpierw dodaj muzykę.",
                "error"
            );
        }

        return;
    }


    if (player.paused) {

        try {

            await player.play();

            isPlaying = true;

        } catch {

            showToast(
                "Nie można odtworzyć utworu.",
                "error"
            );

        }

    } else {

        player.pause();

        isPlaying = false;
    }


    updatePlayButton();
}


function updatePlayButton() {

    if (!playButton) {
        return;
    }


    playButton.textContent =
        isPlaying
            ? "❚❚"
            : "▶";
}


/* =========================================================
   PLAYER EVENTS
   ========================================================= */

if (player) {

    player.addEventListener(
        "play",
        () => {

            isPlaying = true;

            updatePlayButton();
        }
    );


    player.addEventListener(
        "pause",
        () => {

            isPlaying = false;

            updatePlayButton();
        }
    );


    player.addEventListener(
        "loadedmetadata",
        () => {

            if (duration) {

                duration.textContent =
                    formatDuration(
                        player.duration
                    );
            }
        }
    );


    player.addEventListener(
        "timeupdate",
        () => {

            if (
                !player.duration ||
                !progressBar
            ) {
                return;
            }


            const percent =
                (
                    player.currentTime /
                    player.duration
                ) * 100;


            progressBar.value =
                percent;


            if (currentTime) {

                currentTime.textContent =
                    formatDuration(
                        player.currentTime
                    );
            }
        }
    );


    player.addEventListener(
        "ended",
        () => {

            isPlaying = false;

            updatePlayButton();

            playNextSong();
        }
    );
}


/* =========================================================
   PLAYER CONTROLS
   ========================================================= */

if (playButton) {

    playButton.addEventListener(
        "click",
        togglePlay
    );
}


if (progressBar) {

    progressBar.addEventListener(
        "input",
        () => {

            if (!player.duration) {
                return;
            }


            player.currentTime =
                (
                    Number(
                        progressBar.value
                    ) / 100
                ) *
                player.duration;
        }
    );
}


if (volume) {

    player.volume =
        Number(
            volume.value
        );


    volume.addEventListener(
        "input",
        () => {

            player.volume =
                Number(
                    volume.value
                );
        }
    );
}


/* =========================================================
   NEXT / PREVIOUS
   ========================================================= */

function getCurrentIndex() {

    if (!currentSong) {
        return -1;
    }


    return songs.findIndex(
        song =>
            String(song.id) ===
            String(currentSong.id)
    );
}


async function playNextSong() {

    if (!songs.length) {
        return;
    }


    const index =
        getCurrentIndex();


    const nextIndex =
        index >= 0
            ? (index + 1) % songs.length
            : 0;


    await playSong(
        songs[nextIndex]
    );
}


async function playPreviousSong() {

    if (!songs.length) {
        return;
    }


    const index =
        getCurrentIndex();


    const previousIndex =
        index > 0
            ? index - 1
            : songs.length - 1;


    await playSong(
        songs[previousIndex]
    );
}


/* =========================================================
   SZUKIWARKA
   ========================================================= */

function performSearch() {

    currentSearch =
        searchInput
            ? searchInput.value.trim()
            : "";


    renderSongs();
}


if (searchButton) {

    searchButton.addEventListener(
        "click",
        performSearch
    );
}


if (searchInput) {

    searchInput.addEventListener(
        "input",
        performSearch
    );


    searchInput.addEventListener(
        "keydown",
        event => {

            if (
                event.key ===
                "Enter"
            ) {

                performSearch();
            }
        }
    );
}


if (sortSelect) {

    sortSelect.addEventListener(
        "change",
        renderSongs
    );
}


/* =========================================================
   OTWARCIE UTWORU
   ========================================================= */

async function openSong(id) {

    const song =
        songs.find(
            item =>
                String(item.id) ===
                String(id)
        );


    if (!song) {
        return;
    }


    let modal =
        document.getElementById(
            "songModal"
        );


    if (!modal) {

        modal =
            createSongModal();

        document.body.appendChild(
            modal
        );
    }


    const cover =
        song.coverUrl
            ? `
                <img
                    src="${escapeHTML(
                        song.coverUrl
                    )}"
                    alt=""
                >
              `
            : "🎵";


    modal.innerHTML = `
        <div class="modal-content">

            <button
                class="modal-close"
                onclick="closeSongModal()"
            >
                ×
            </button>


            <div class="modal-cover">
                ${cover}
            </div>


            <div class="modal-info">

                <p class="section-label">
                    ABY GMUSIC
                </p>

                <h2>
                    ${escapeHTML(
                        song.title ||
                        "Bez tytułu"
                    )}
                </h2>

                <p>
                    ${escapeHTML(
                        song.artist ||
                        "Nieznany artysta"
                    )}
                </p>

                ${
                    song.genre
                        ? `
                            <p class="song-genre">
                                ${escapeHTML(
                                    song.genre
                                )}
                            </p>
                          `
                        : ""
                }


                <div class="song-meta">

                    <span>
                        ▶ ${
                            Number(
                                song.plays || 0
                            )
                        }
                    </span>

                    <span>
                        📅 ${
                            formatDate(
                                song.createdAt
                            )
                        }
                    </span>

                </div>


                ${
                    song.description
                        ? `
                            <p class="modal-description">
                                ${escapeHTML(
                                    song.description
                                )}
                            </p>
                          `
                        : ""
                }


                <button
                    class="primary-button"
                    onclick="playSongById('${escapeHTML(
                        song.id
                    )}')"
                >
                    ▶ Odtwórz
                </button>

            </div>


            <div class="comments-section">

                <h3>
                    💬 Komentarze
                </h3>

                <div
                    id="commentsList"
                    class="comments-list"
                >
                    <div class="loading">
                        <div class="spinner"></div>
                    </div>
                </div>


                <form
                    id="commentForm"
                    class="comment-form"
                >

                    <input
                        type="text"
                        id="commentInput"
                        placeholder="Napisz komentarz..."
                        maxlength="500"
                        required
                    >

                    <button type="submit">
                        Wyślij
                    </button>

                </form>

            </div>

        </div>
    `;


    modal.classList.remove(
        "hidden"
    );


    await loadComments(
        song.id
    );


    const commentForm =
        document.getElementById(
            "commentForm"
        );


    if (commentForm) {

        commentForm.addEventListener(
            "submit",
            async event => {

                event.preventDefault();

                await addComment(
                    song.id
                );
            }
        );
    }
}


function createSongModal() {

    const modal =
        document.createElement("div");

    modal.id =
        "songModal";

    modal.className =
        "modal hidden";


    modal.addEventListener(
        "click",
        event => {

            if (
                event.target ===
                modal
            ) {

                closeSongModal();
            }
        }
    );


    return modal;
}


function closeSongModal() {

    const modal =
        document.getElementById(
            "songModal"
        );


    if (modal) {

        modal.classList.add(
            "hidden"
        );
    }
}


/* =========================================================
   KOMENTARZE
   ========================================================= */

async function loadComments(songId) {

    const list =
        document.getElementById(
            "commentsList"
        );


    if (!list) {
        return;
    }


    try {

        const data =
            await apiRequest(
                `/songs/${encodeURIComponent(
                    songId
                )}/comments`
            );


        const comments =
            Array.isArray(data)
                ? data
                : data.comments || [];


        if (!comments.length) {

            list.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">💬</div>

                    <p>
                        Jeszcze nie ma komentarzy.
                    </p>
                </div>
            `;

            return;
        }


        list.innerHTML =
            comments
                .map(
                    createCommentHTML
                )
                .join("");


    } catch (error) {

        console.error(error);

        list.innerHTML = `
            <p style="color:#fca5a5;">
                Nie udało się pobrać komentarzy.
            </p>
        `;
    }
}


function createCommentHTML(comment) {

    const user =
        escapeHTML(
            comment.username ||
            comment.user?.username ||
            "Użytkownik"
        );


    const text =
        escapeHTML(
            comment.text ||
            ""
        );


    const date =
        formatDate(
            comment.createdAt
        );


    const currentUser =
        getUser();


    const canDelete =
        currentUser &&
        (
            String(
                comment.userId
            ) ===
            String(
                currentUser.id
            )
        );


    return `
        <div class="comment">

            <div class="comment-header">

                <span class="comment-user">
                    ${user}
                </span>

                <span class="comment-date">
                    ${date}
                </span>

            </div>

            ${
                canDelete
                    ? `
                        <button
                            class="comment-delete"
                            onclick="deleteComment('${escapeHTML(
                                comment.id
                            )}')"
                        >
                            Usuń
                        </button>
                      `
                    : ""
            }

            <div class="comment-text">
                ${text}
            </div>

        </div>
    `;
}


async function addComment(songId) {

    const input =
        document.getElementById(
            "commentInput"
        );


    if (!input) {
        return;
    }


    const text =
        input.value.trim();


    if (!text) {
        return;
    }


    if (!getToken()) {

        showToast(
            "Zaloguj się, aby komentować.",
            "error"
        );

        return;
    }


    try {

        await apiRequest(
            `/songs/${encodeURIComponent(
                songId
            )}/comments`,
            {
                method: "POST",

                body: JSON.stringify({
                    text
                })
            }
        );


        input.value = "";

        await loadComments(
            songId
        );


        showToast(
            "Komentarz dodany!"
        );


    } catch (error) {

        showToast(
            error.message,
            "error"
        );
    }
}


async function deleteComment(
    commentId
) {

    if (!getToken()) {
        return;
    }


    if (
        !confirm(
            "Czy na pewno chcesz usunąć komentarz?"
        )
    ) {
        return;
    }


    try {

        await apiRequest(
            `/comments/${encodeURIComponent(
                commentId
            )}`,
            {
                method: "DELETE"
            }
        );


        if (currentSong) {

            await loadComments(
                currentSong.id
            );
        }


        showToast(
            "Komentarz usunięty."
        );


    } catch (error) {

        showToast(
            error.message,
            "error"
        );
    }
}


/* =========================================================
   USUWANIE UTWORU
   ========================================================= */

async function deleteSong(id) {

    if (!getToken()) {

        showToast(
            "Musisz być zalogowany.",
            "error"
        );

        return;
    }


    const song =
        songs.find(
            item =>
                String(item.id) ===
                String(id)
        );


    if (!song) {
        return;
    }


    if (
        !confirm(
            `Usunąć "${song.title}"?`
        )
    ) {
        return;
    }


    try {

        await apiRequest(
            `/songs/${encodeURIComponent(
                id
            )}`,
            {
                method: "DELETE"
            }
        );


        songs =
            songs.filter(
                item =>
                    String(item.id) !==
                    String(id)
            );


        renderSongs();

        updateStats();


        showToast(
            "Utwór został usunięty."
        );


    } catch (error) {

        showToast(
            error.message,
            "error"
        );
    }
}


/* =========================================================
   STATYSTYKI
   ========================================================= */

function updateStats() {

    const songsCount =
        document.getElementById(
            "songsCount"
        );


    const totalPlays =
        document.getElementById(
            "totalPlays"
        );


    if (songsCount) {

        songsCount.textContent =
            songs.length;
    }


    if (totalPlays) {

        totalPlays.textContent =
            songs.reduce(
                (
                    total,
                    song
                ) =>
                    total +
                    Number(
                        song.plays || 0
                    ),
                0
            );
    }


    const usersCount =
        document.getElementById(
            "usersCount"
        );


    if (usersCount) {

        loadUsersCount();
    }
}


async function loadUsersCount() {

    const element =
        document.getElementById(
            "usersCount"
        );


    if (!element) {
        return;
    }


    try {

        const data =
            await apiRequest(
                "/stats"
            );


        element.textContent =
            data.users ??
            data.usersCount ??
            "—";


    } catch {

        element.textContent =
            "—";
    }
}


/* =========================================================
   LOGOUT
   ========================================================= */

function logout(showMessage = true) {

    localStorage.removeItem(
        "abyGmusicToken"
    );

    localStorage.removeItem(
        "abyGmusicUser"
    );

    sessionStorage.removeItem(
        "abyGmusicToken"
    );


    if (showMessage) {

        showToast(
            "Wylogowano."
        );
    }


    updateUserInterface();
}


/* =========================================================
   UI UŻYTKOWNIKA
   ========================================================= */

function updateUserInterface() {

    const user =
        getUser();


    const loginLinks =
        document.querySelectorAll(
            "[data-login-link]"
        );


    const logoutButtons =
        document.querySelectorAll(
            "[data-logout]"
        );


    const profileName =
        document.getElementById(
            "profileName"
        );


    if (user) {

        loginLinks.forEach(
            element => {

                element.classList.add(
                    "hidden"
                );
            }
        );


        logoutButtons.forEach(
            element => {

                element.classList.remove(
                    "hidden"
                );
            }
        );


        if (profileName) {

            profileName.textContent =
                user.username ||
                user.email ||
                "Użytkownik";
        }


    } else {

        loginLinks.forEach(
            element => {

                element.classList.remove(
                    "hidden"
                );
            }
        );


        logoutButtons.forEach(
            element => {

                element.classList.add(
                    "hidden"
                );
            }
        );
    }
}


/* =========================================================
   NAWIGACJA
   ========================================================= */

function showSection(sectionName) {

    const sections =
        document.querySelectorAll(
            ".page-section"
        );


    sections.forEach(
        section => {

            section.classList.remove(
                "active-section"
            );
        }
    );


    const target =
        document.getElementById(
            sectionName
        );


    if (target) {

        target.classList.add(
            "active-section"
        );
    }


    const buttons =
        document.querySelectorAll(
            "[data-section]"
        );


    buttons.forEach(
        button => {

            button.classList.toggle(
                "active",
                button.dataset.section ===
                sectionName
            );
        }
    );


    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}


document.addEventListener(
    "click",
    event => {

        const button =
            event.target.closest(
                "[data-section]"
            );


        if (!button) {
            return;
        }


        event.preventDefault();


        showSection(
            button.dataset.section
        );
    }
);


/* =========================================================
   UPLOAD
   ========================================================= */

const uploadForm =
    document.getElementById(
        "uploadForm"
    );


if (uploadForm) {

    const audioInput =
        document.getElementById(
            "audioFile"
        );

    const coverInput =
        document.getElementById(
            "coverFile"
        );

    const selectedFile =
        document.getElementById(
            "selectedFile"
        );

    const coverPreview =
        document.getElementById(
            "coverPreview"
        );

    const uploadProgress =
        document.getElementById(
            "uploadProgress"
        );

    const uploadProgressBar =
        document.getElementById(
            "uploadProgressBar"
        );


    if (audioInput) {

        audioInput.addEventListener(
            "change",
            () => {

                const file =
                    audioInput.files[0];


                if (file && selectedFile) {

                    selectedFile.textContent =
                        `🎵 ${file.name}`;
                }
            }
        );
    }


    if (coverInput) {

        coverInput.addEventListener(
            "change",
            () => {

                const file =
                    coverInput.files[0];


                if (!file) {
                    return;
                }


                if (
                    !file.type.startsWith(
                        "image/"
                    )
                ) {

                    showToast(
                        "Okładka musi być obrazem.",
                        "error"
                    );

                    coverInput.value =
                        "";

                    return;
                }


                const reader =
                    new FileReader();


                reader.onload =
                    event => {

                        if (coverPreview) {

                            coverPreview.innerHTML =
                                `
                                <img
                                    src="${event.target.result}"
                                    alt="Podgląd okładki"
                                >
                                `;
                        }
                    };


                reader.readAsDataURL(
                    file
                );
            }
        );
    }


    uploadForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            if (!getToken()) {

                showToast(
                    "Zaloguj się, aby wrzucać muzykę.",
                    "error"
                );

                return;
            }


            const audio =
                audioInput?.files[0];


            if (!audio) {

                showToast(
                    "Wybierz plik MP3.",
                    "error"
                );

                return;
            }


            const title =
                document.getElementById(
                    "songTitle"
                )?.value.trim();


            if (!title) {

                showToast(
                    "Podaj tytuł utworu.",
                    "error"
                );

                return;
            }


            const formData =
                new FormData();


            formData.append(
                "audio",
                audio
            );


            if (coverInput?.files[0]) {

                formData.append(
                    "cover",
                    coverInput.files[0]
                );
            }


            formData.append(
                "title",
                title
            );


            const artist =
                document.getElementById(
                    "songArtist"
                )?.value.trim();


            const genre =
                document.getElementById(
                    "songGenre"
                )?.value.trim();


            const description =
                document.getElementById(
                    "songDescription"
                )?.value.trim();


            formData.append(
                "artist",
                artist
            );


            formData.append(
                "genre",
                genre
            );


            formData.append(
                "description",
                description
            );


            const submitButton =
                uploadForm.querySelector(
                    "button[type='submit']"
                );


            if (submitButton) {

                submitButton.disabled =
                    true;

                submitButton.textContent =
                    "⏳ Wysyłanie...";
            }


            if (uploadProgress) {

                uploadProgress.classList.remove(
                    "hidden"
                );
            }


            try {

                /*
                 * XMLHttpRequest pozwala pokazywać
                 * prawdziwy procent wysyłania pliku.
                 */

                const result =
                    await uploadWithProgress(
                        "/songs/upload",
                        formData,
                        percent => {

                            if (
                                uploadProgressBar
                            ) {

                                uploadProgressBar.style.width =
                                    percent + "%";
                            }
                        }
                    );


                const newSong =
                    result.song ||
                    result;


                songs.unshift(
                    newSong
                );


                renderSongs();

                updateStats();


                uploadForm.reset();


                if (selectedFile) {

                    selectedFile.textContent =
                        "";
                }


                if (coverPreview) {

                    coverPreview.innerHTML =
                        "🖼️";
                }


                if (uploadProgress) {

                    uploadProgress.classList.add(
                        "hidden"
                    );
                }


                showToast(
                    "Muzyka została dodana! 🎵"
                );


                showSection(
                    "home"
                );


            } catch (error) {

                console.error(error);

                showToast(
                    error.message ||
                    "Nie udało się wysłać pliku.",
                    "error"
                );

            } finally {

                if (submitButton) {

                    submitButton.disabled =
                        false;

                    submitButton.textContent =
                        "🚀 Opublikuj utwór";
                }
            }
        }
    );
}


/* =========================================================
   UPLOAD Z PRAWDZIWYM PROGRESEM
   ========================================================= */

function uploadWithProgress(
    endpoint,
    formData,
    onProgress
) {

    return new Promise(
        (
            resolve,
            reject
        ) => {

            const xhr =
                new XMLHttpRequest();


            xhr.open(
                "POST",
                API + endpoint
            );


            const token =
                getToken();


            if (token) {

                xhr.setRequestHeader(
                    "Authorization",
                    `Bearer ${token}`
                );
            }


            xhr.upload.onprogress =
                event => {

                    if (
                        event.lengthComputable
                    ) {

                        const percent =
                            Math.round(
                                (
                                    event.loaded /
                                    event.total
                                ) * 100
                            );


                        onProgress(
                            percent
                        );
                    }
                };


            xhr.onload =
                () => {

                    let data;


                    try {

                        data =
                            JSON.parse(
                                xhr.responseText
                            );

                    } catch {

                        data = {};
                    }


                    if (
                        xhr.status >= 200 &&
                        xhr.status < 300
                    ) {

                        resolve(
                            data
                        );

                    } else {

                        reject(
                            new Error(
                                data.message ||
                                "Serwer odrzucił plik."
                            )
                        );
                    }
                };


            xhr.onerror =
                () => {

                    reject(
                        new Error(
                            "Błąd połączenia z serwerem."
                        )
                    );
                };


            xhr.send(
                formData
            );
        }
    );
}


/* =========================================================
   PROFILE
   ========================================================= */

async function loadProfile() {

    const user =
        getUser();


    const profileSection =
        document.getElementById(
            "profile"
        );


    if (
        !profileSection ||
        !user
    ) {
        return;
    }


    const username =
        profileSection.querySelector(
            "#profileUsername"
        );


    const email =
        profileSection.querySelector(
            "#profileEmail"
        );


    if (username) {

        username.textContent =
            user.username ||
            "Użytkownik";
    }


    if (email) {

        email.textContent =
            user.email ||
            "";
    }


    try {

        const data =
            await apiRequest(
                "/me"
            );


        const updatedUser =
            data.user ||
            data;


        localStorage.setItem(
            "abyGmusicUser",
            JSON.stringify(
                updatedUser
            )
        );


    } catch {
        // Profil może działać
        // również bez dodatkowego requestu.
    }
}


/* =========================================================
   PRZYCISKI WYLOGOWANIA
   ========================================================= */

document.addEventListener(
    "click",
    event => {

        const button =
            event.target.closest(
                "[data-logout]"
            );


        if (button) {

            logout();
        }
    }
);


/* =========================================================
   ESC — ZAMKNIĘCIE MODALA
   ========================================================= */

document.addEventListener(
    "keydown",
    event => {

        if (
            event.key ===
            "Escape"
        ) {

            closeSongModal();
        }
    }
);


/* =========================================================
   START
   ========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    async () => {

        updateUserInterface();

        await loadSongs();

        await loadProfile();

    }
);


/* =========================================================
   FUNKCJE GLOBALNE
   ========================================================= */

window.loadSongs =
    loadSongs;

window.renderSongs =
    renderSongs;

window.playSong =
    playSong;

window.playSongById =
    playSongById;

window.togglePlay =
    togglePlay;

window.playNextSong =
    playNextSong;

window.playPreviousSong =
    playPreviousSong;

window.openSong =
    openSong;

window.closeSongModal =
    closeSongModal;

window.deleteSong =
    deleteSong;

window.deleteComment =
    deleteComment;

window.logout =
    logout;

window.showSection =
    showSection;

window.showToast =
    showToast;