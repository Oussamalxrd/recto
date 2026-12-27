// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Google sign-in. Neither value is a secret: Google checks the app's package name and
// signing key on Android, and the web address in a browser. See README, "Google sign-in".
export const CONFIG = {
    googleAndroid: true, // true once the Android client exists in the Google Cloud project
    googleWebClient: '897720674361-s7ikaacrob19rfnipq3cuqbh6rgd3q0g.apps.googleusercontent.com', // the web client's ID
}
