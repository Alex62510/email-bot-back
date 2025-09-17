let credentials = {
    imapUser: process.env.IMAP_USER,
    imapPass: process.env.IMAP_PASS,
    smtpUser: process.env.SMTP_USER,
    smtpPass: process.env.SMTP_PASS
};

export function getCredentials() {
    return credentials;
}

export function setCredentials(newCreds) {
    credentials = { ...credentials, ...newCreds };
    console.log('Креды обновлены:', { ...credentials, imapPass: '***', smtpPass: '***' });
}
