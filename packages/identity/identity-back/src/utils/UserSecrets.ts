export const userSecretFields = [
    'password', 'authSubject', 'emailCode', 'emailCodeExpiresAt', 'emailVerificationLastAttemptAt', 'phoneCode', 'recoveryCode', 'recoveryCodeExpiresAt',
] as const;

export function hideUserSecrets(user: any) {
    if (!user) return user;
    for (const field of userSecretFields) delete user[field];
    return user;
}
