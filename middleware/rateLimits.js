const rateLimit = require('express-rate-limit');

const isTest = process.env.NODE_ENV === 'test';

function makeLimiter(windowMs, max, message) {
  return rateLimit({
    windowMs,
    max: isTest ? 1000 : max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message }
  });
}

const orderLimiter = makeLimiter(
  15 * 60 * 1000,
  20,
  'Too many order attempts. Please wait a few minutes and try again.'
);

const trackLimiter = makeLimiter(
  15 * 60 * 1000,
  40,
  'Too many tracking requests. Please wait a few minutes and try again.'
);

const enquiryLimiter = makeLimiter(
  15 * 60 * 1000,
  20,
  'Too many enquiry requests. Please wait a few minutes and try again.'
);

const loginLimiter = makeLimiter(
  15 * 60 * 1000,
  10,
  'Too many login attempts. Please wait 15 minutes before trying again.'
);

module.exports = {
  orderLimiter,
  trackLimiter,
  enquiryLimiter,
  loginLimiter
};
