export function validateAuth({ name, email, password }, isRegister) {
  const errors = {};
  if (isRegister && name.trim().length < 2) errors.name = 'Enter your full name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Enter a valid email address';
  if (!password) errors.password = 'Enter your password';
  else if (isRegister && (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) {
    errors.password = 'Use at least 8 characters with a letter and a number';
  }
  return errors;
}

export const isMeetingCode = (value) => {
  const last = value.trim().toLowerCase().split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() || '';
  return last.replace(/[^a-z]/g, '').length === 10;
};

/** Accepts a bare code or a pasted invite link (…/join?code=xxx or …/room/xxx). */
export function extractCode(value) {
  const match = value.match(/[?&]code=([A-Za-z-]+)/);
  return (match ? match[1] : value).trim();
}
