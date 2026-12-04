import { supabase } from "./supabase.js";

// "mode" : "login" (connexion) ou "signup" (inscription)
let mode = "login";

const authModal = document.getElementById("authModal");
const authTitle = document.getElementById("authTitle");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authUsernameField = document.getElementById("authUsernameField");
const authUsername = document.getElementById("authUsername");
const authSubmit = document.getElementById("authSubmit");
const authSwitch = document.getElementById("authSwitch");
const authMessage = document.getElementById("authMessage");

function setMode(newMode) {
    mode = newMode;
    authTitle.textContent = mode === "login" ? "Connexion" : "Inscription";
    authSubmit.textContent = mode === "login" ? "Se connecter" : "Créer mon compte";
    authSwitch.textContent = mode === "login"
        ? "Pas de compte ? S'inscrire"
        : "J'ai déjà un compte ? Se connecter";
    // Le pseudo n'est demandé qu'à l'inscription
    authUsernameField.hidden = mode === "login";
    authMessage.textContent = "";
}

authSwitch.addEventListener("click", () => {
    setMode(mode === "login" ? "signup" : "login");
});

export function openAuth() {
    setMode("login");
    authModal.hidden = false;
}

// Le clic sur "Se connecter / Créer mon compte"
authSubmit.addEventListener("click", async () => {
    const email = authEmail.value.trim();
    const password = authPassword.value;

    if (!email || !password) {
        authMessage.textContent = "Remplis l'e-mail et le mot de passe.";
        return;
    }

    authMessage.textContent = "Un instant...";

    if (mode === "signup") {
        const username = authUsername.value.trim();
        if (!username) {
            authMessage.textContent = "Choisis un pseudo.";
            return;
        }

        // options.data.username : c'est LÀ que handle_new_user lit le pseudo
        const { error } = await supabase.auth.signUp({
            email,
            password,
            options: { data: { username } }
        });

        if (error) {
            authMessage.textContent = traduisErreur(error.message);
            return;
        }

        authMessage.textContent = "Compte créé ! Vérifie ta boîte mail pour confirmer.";
    } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });

        if (error) {
            authMessage.textContent = traduisErreur(error.message);
            return;
        }

        authMessage.textContent = "Connecté !";
        setTimeout(() => { location.reload(); }, 500);
    }
});

// Les messages d'erreur de Supabase sont en anglais : on traduit les plus courants
function traduisErreur(message) {
    if (message.includes("Invalid login credentials")) return "E-mail ou mot de passe incorrect.";
    if (message.includes("already registered")) return "Cet e-mail a déjà un compte.";
    if (message.includes("at least 6")) return "Le mot de passe doit faire au moins 6 caractères.";
    if (message.includes("rate limit")) return "Trop d'essais. Attends un moment.";
    return message;
}

export async function signOut() {
    await supabase.auth.signOut();
}