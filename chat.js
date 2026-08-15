"use strict";

/*
=========================================================
ABY GMUSIC — CHAT
=========================================================

Ten plik obsługuje:
- listę wiadomości
- wysyłanie wiadomości
- automatyczne odświeżanie
- usuwanie własnych wiadomości
- status zalogowania
- przewijanie czatu
=========================================================
*/


const CHAT_API = "/api";

let chatRefreshTimer = null;
let lastMessageId = null;


/* ======================================================
   POMOCNICZE
====================================================== */

function chatGetToken() {
    return (
        localStorage.getItem("abyGmusicToken") ||
        sessionStorage.getItem("abyGmusicToken") ||
        ""
    );
}


function chatGetUser() {
    try {
        const user =
            localStorage.getItem("abyGmusicUser");

        return user ? JSON.parse(user) : null;

    } catch {
        return null;
    }
}


function chatEscape(value) {

    if (
        value === null ||
        value === undefined
    ) {
        return "";
    }

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


function chatFormatDate(date) {

    if (!date) {
        return "";
    }

    const d = new Date(date);

    if (Number.isNaN(d.getTime())) {
        return "";
    }

    return d.toLocaleString("pl-PL", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    });
}


/* ======================================================
   ELEMENTY
====================================================== */

function getChatElements() {

    return {

        box:
            document.getElementById(
                "chatMessages"
            ),

        form:
            document.getElementById(
                "chatForm"
            ),

        input:
            document.getElementById(
                "chatInput"
            ),

        send:
            document.getElementById(
                "chatSend"
            ),

        status:
            document.getElementById(
                "chatStatus"
            ),

        online:
            document.getElementById(
                "chatOnline"
            )
    };
}


/* ======================================================
   API
====================================================== */

async function chatRequest(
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
        chatGetToken();


    if (token) {

        headers["Authorization"] =
            `Bearer ${token}`;
    }


    const response =
        await fetch(
            CHAT_API + endpoint,
            {
                ...options,
                headers
            }
        );


    let data = {};


    try {

        data =
            await response.json();

    } catch {
        data = {};
    }


    if (!response.ok) {

        throw new Error(
            data.message ||
            "Wystąpił błąd czatu."
        );
    }


    return data;
}


/* ======================================================
   RENDER WIADOMOŚCI
====================================================== */

function renderChatMessages(messages) {

    const {
        box
    } = getChatElements();


    if (!box) {
        return;
    }


    if (!Array.isArray(messages)) {

        messages = [];
    }


    if (!messages.length) {

        box.innerHTML = `
            <div class="chat-empty">

                <div class="chat-empty-icon">
                    💬
                </div>

                <h3>
                    Czat jest pusty
                </h3>

                <p>
                    Napisz pierwszą wiadomość!
                </p>

            </div>
        `;

        return;
    }


    const currentUser =
        chatGetUser();


    box.innerHTML =
        messages
            .map(
                message =>
                    createChatMessage(
                        message,
                        currentUser
                    )
            )
            .join("");


    scrollChatToBottom();
}


/* ======================================================
   POJEDYNCZA WIADOMOŚĆ
====================================================== */

function createChatMessage(
    message,
    currentUser
) {

    const messageUser =
        message.user ||
        {};


    const userId =
        message.userId ||
        messageUser.id ||
        "";


    const username =
        message.username ||
        messageUser.username ||
        "Użytkownik";


    const text =
        message.text ||
        message.message ||
        "";


    const date =
        message.createdAt ||
        message.created_at;


    const avatar =
        message.avatarUrl ||
        messageUser.avatarUrl ||
        "";


    const isMine =
        currentUser &&
        String(userId) ===
        String(currentUser.id);


    const avatarHTML =
        avatar

            ? `
                <img
                    src="${chatEscape(avatar)}"
                    alt=""
                    class="chat-avatar"
                >
              `

            : `
                <div class="chat-avatar chat-avatar-default">
                    ${chatEscape(
                        username
                            .charAt(0)
                            .toUpperCase()
                    )}
                </div>
              `;


    return `
        <div
            class="chat-message ${
                isMine
                    ? "chat-message-own"
                    : ""
            }"
            data-message-id="${chatEscape(
                message.id
            )}"
        >

            ${avatarHTML}

            <div class="chat-message-content">

                <div class="chat-message-header">

                    <strong>
                        ${chatEscape(
                            username
                        )}
                    </strong>

                    <span>
                        ${chatFormatDate(
                            date
                        )}
                    </span>

                </div>


                <div class="chat-message-text">
                    ${chatEscape(text)}
                </div>


                ${
                    isMine

                        ? `
                            <button
                                class="chat-delete-button"
                                onclick="deleteChatMessage('${chatEscape(
                                    message.id
                                )}')"
                            >
                                Usuń
                            </button>
                          `

                        : ""
                }

            </div>

        </div>
    `;
}


/* ======================================================
   POBIERANIE WIADOMOŚCI
====================================================== */

async function loadChat() {

    const {
        box,
        status
    } = getChatElements();


    if (!box) {
        return;
    }


    try {

        const data =
            await chatRequest(
                "/chat/messages"
            );


        const messages =
            Array.isArray(data)
                ? data
                : data.messages || [];


        if (messages.length) {

            lastMessageId =
                messages[
                    messages.length - 1
                ].id;
        }


        renderChatMessages(
            messages
        );


        if (status) {

            status.textContent =
                "● Połączono";

            status.className =
                "chat-status online";
        }


        updateOnlineUsers();

    } catch (error) {

        console.error(
            "Chat error:",
            error
        );


        if (status) {

            status.textContent =
                "● Offline";

            status.className =
                "chat-status offline";
        }


        if (!box.innerHTML) {

            box.innerHTML = `
                <div class="chat-error">

                    <div>
                        ⚠️
                    </div>

                    <h3>
                        Nie udało się połączyć z czatem
                    </h3>

                    <p>
                        Sprawdź, czy serwer ABY Gmusic działa.
                    </p>

                    <button
                        onclick="loadChat()"
                        class="primary-button"
                    >
                        🔄 Spróbuj ponownie
                    </button>

                </div>
            `;
        }
    }
}


/* ======================================================
   WYSYŁANIE WIADOMOŚCI
====================================================== */

async function sendChatMessage() {

    const {
        input,
        send
    } = getChatElements();


    if (!input) {
        return;
    }


    const text =
        input.value.trim();


    if (!text) {
        return;
    }


    const token =
        chatGetToken();


    if (!token) {

        if (typeof showToast === "function") {

            showToast(
                "Zaloguj się, aby pisać na czacie.",
                "error"
            );

        } else {

            alert(
                "Zaloguj się, aby pisać na czacie."
            );
        }

        return;
    }


    if (text.length > 1000) {

        showChatError(
            "Wiadomość może mieć maksymalnie 1000 znaków."
        );

        return;
    }


    if (send) {

        send.disabled =
            true;

        send.textContent =
            "⏳";
    }


    try {

        await chatRequest(
            "/chat/messages",
            {
                method: "POST",

                body: JSON.stringify({
                    text
                })
            }
        );


        input.value = "";


        await loadChat();


        input.focus();


    } catch (error) {

        console.error(
            error
        );


        showChatError(
            error.message ||
            "Nie udało się wysłać wiadomości."
        );


    } finally {

        if (send) {

            send.disabled =
                false;

            send.textContent =
                "➤";
        }
    }
}


/* ======================================================
   USUWANIE WIADOMOŚCI
====================================================== */

async function deleteChatMessage(
    messageId
) {

    if (!messageId) {
        return;
    }


    if (
        !confirm(
            "Czy na pewno chcesz usunąć tę wiadomość?"
        )
    ) {
        return;
    }


    try {

        await chatRequest(
            `/chat/messages/${encodeURIComponent(
                messageId
            )}`,
            {
                method: "DELETE"
            }
        );


        await loadChat();


        if (
            typeof showToast ===
            "function"
        ) {

            showToast(
                "Wiadomość została usunięta."
            );
        }


    } catch (error) {

        console.error(
            error
        );


        showChatError(
            error.message ||
            "Nie udało się usunąć wiadomości."
        );
    }
}


/* ======================================================
   LICZBA OSÓB ONLINE
====================================================== */

async function updateOnlineUsers() {

    const {
        online
    } = getChatElements();


    if (!online) {
        return;
    }


    try {

        const data =
            await chatRequest(
                "/chat/online"
            );


        const count =
            data.count ??
            data.online ??
            data.users ??
            0;


        online.textContent =
            `${count} online`;

    } catch {

        online.textContent =
            "";
    }
}


/* ======================================================
   BŁĘDY
====================================================== */

function showChatError(
    message
) {

    if (
        typeof showToast ===
        "function"
    ) {

        showToast(
            message,
            "error"
        );

    } else {

        alert(message);
    }
}


/* ======================================================
   ENTER / SHIFT+ENTER
====================================================== */

function setupChatInput() {

    const {
        input
    } = getChatElements();


    if (!input) {
        return;
    }


    input.addEventListener(
        "keydown",
        event => {

            /*
             * Enter = wyślij
             *
             * Shift + Enter =
             * nowa linia
             */

            if (
                event.key === "Enter" &&
                !event.shiftKey
            ) {

                event.preventDefault();

                sendChatMessage();
            }
        }
    );
}


/* ======================================================
   FORMULARZ
====================================================== */

function setupChatForm() {

    const {
        form
    } = getChatElements();


    if (!form) {
        return;
    }


    form.addEventListener(
        "submit",
        event => {

            event.preventDefault();

            sendChatMessage();
        }
    );
}


/* ======================================================
   AUTOMATYCZNE ODŚWIEŻANIE
====================================================== */

function startChatRefresh() {

    stopChatRefresh();


    /*
     * Co 3 sekundy sprawdzamy nowe wiadomości.
     *
     * To działa nawet bez WebSocketów.
     */

    chatRefreshTimer =
        setInterval(
            async () => {

                /*
                 * Nie odświeżamy czatu,
                 * kiedy użytkownik jest
                 * poza zakładką.
                 */

                if (
                    document.hidden
                ) {
                    return;
                }


                await loadChat();

            },
            3000
        );
}


function stopChatRefresh() {

    if (
        chatRefreshTimer
    ) {

        clearInterval(
            chatRefreshTimer
        );

        chatRefreshTimer =
            null;
    }
}


/* ======================================================
   SCROLL
====================================================== */

function scrollChatToBottom() {

    const {
        box
    } = getChatElements();


    if (!box) {
        return;
    }


    box.scrollTop =
        box.scrollHeight;
}


/* ======================================================
   OTWIERANIE CZATU
====================================================== */

function openChat() {

    const chat =
        document.getElementById(
            "chat"
        );


    if (chat) {

        chat.classList.remove(
            "hidden"
        );

        chat.classList.add(
            "active-section"
        );
    }


    loadChat();

    startChatRefresh();
}


/* ======================================================
   ZAMYKANIE CZATU
====================================================== */

function closeChat() {

    stopChatRefresh();
}


/* ======================================================
   START
====================================================== */

document.addEventListener(
    "DOMContentLoaded",
    () => {

        const elements =
            getChatElements();


        /*
         * Jeżeli na stronie istnieje
         * sekcja czatu, uruchamiamy go.
         */

        if (
            elements.box
        ) {

            setupChatForm();

            setupChatInput();

            loadChat();

            startChatRefresh();
        }
    }
);


/* ======================================================
   KIEDY WRACAMY DO KARTY
====================================================== */

document.addEventListener(
    "visibilitychange",
    () => {

        if (
            document.hidden
        ) {

            stopChatRefresh();

        } else {

            loadChat();

            startChatRefresh();
        }
    }
);


/* ======================================================
   FUNKCJE GLOBALNE
====================================================== */

window.loadChat =
    loadChat;

window.sendChatMessage =
    sendChatMessage;

window.deleteChatMessage =
    deleteChatMessage;

window.openChat =
    openChat;

window.closeChat =
    closeChat;

window.scrollChatToBottom =
    scrollChatToBottom;