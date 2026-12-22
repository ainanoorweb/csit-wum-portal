// Small checks shared by the forms and the tests.
export const MIN_PASSWORD = 8;

export function validateEmail(email: string) {
  if (!email) return 'Enter your email.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
  return null;
}

export function validateNewPassword(password: string, confirm: string) {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (password.length > 72) return 'Use 72 characters or fewer.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Use at least one letter and one number.';
  if (password !== confirm) return "The two passwords don't match.";
  return null;
}

export function lockedMessage(seconds: number) {
  const mins = Math.max(1, Math.ceil(seconds / 60));
  return `Too many failed tries. This account is locked for ${mins} minute${mins === 1 ? '' : 's'}. You can reset your password instead.`;
}
