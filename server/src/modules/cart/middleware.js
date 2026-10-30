import { randomUUID } from 'node:crypto';
import { redis } from '../../core/redis.js';
import { forbidden, conflict } from '../../core/errors.js';

const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;
const SEVEN_DAYS_MS = SEVEN_DAYS_SECONDS * 1000;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

// Redis executes the whole script atomically.
// Concurrent requests cannot merge the same guest cart twice.
const MERGE_CART_SCRIPT = `
  local items = redis.call('HGETALL', KEYS[1])

  if #items == 0 then
    return 0
  end

  -- Validate all quantities before changing either cart.
  for i = 1, #items, 2 do
    local incoming = tonumber(items[i + 1])
    local current = tonumber(
      redis.call('HGET', KEYS[2], items[i]) or '0'
    )

    if not incoming or not current
      or incoming < 1 or current < 0
      or incoming ~= math.floor(incoming)
      or current ~= math.floor(current)
      or incoming + current > 65535 then
      return -1
    end
  end

  for i = 1, #items, 2 do
    redis.call('HINCRBY', KEYS[2], items[i], items[i + 1])
  end

   redis.call('EXPIRE', KEYS[2], ARGV[1])
   redis.call('SET', KEYS[3], ARGV[2], 'EX', ARGV[1])
   redis.call('DEL', KEYS[1])

  return 1
`;

export function refreshGuestCartCookie(req, res) {
  if (req.user || !req.cartKey?.startsWith('cart:g:')) return;

  const guestId = req.cartKey.slice('cart:g:'.length);
  if (!UUID_PATTERN.test(guestId)) return;

  res.cookie('guest_cart', guestId, {
    ...cookieOptions,
    maxAge: SEVEN_DAYS_MS,
  });
}

export async function identifyCart(req, res, next) {
  try {
    const guestId = req.cookies?.guest_cart;
    const validGuestId =
      typeof guestId === 'string' && UUID_PATTERN.test(guestId);

    if (req.user) {
      if (req.user.role !== 'customer') {
        throw forbidden('Customer account required');
      }

      req.cartKey = `cart:u:${req.user.id}`;

      if (validGuestId) {
        const result = await redis.eval(MERGE_CART_SCRIPT, {
                  keys: [
                    `cart:g:${guestId}`,
                    req.cartKey,
                    `${req.cartKey}:revision`,
                  ],
                  arguments: [
                    String(SEVEN_DAYS_SECONDS),
                    randomUUID(),
                  ],
        });

        if (result === -1) {
          throw conflict(
            'CART_QUANTITY_LIMIT',
            'Combined cart quantity exceeds the allowed limit',
          );
        }
      }

      if (guestId !== undefined) {
        res.clearCookie('guest_cart', cookieOptions);
      }

      return next();
    }

    let id = guestId;

    if (!validGuestId) {
      id = randomUUID();

      res.cookie('guest_cart', id, {
        ...cookieOptions,
        maxAge: SEVEN_DAYS_MS,
      });
    }

    req.cartKey = `cart:g:${id}`;
    next();
  } catch (err) {
    next(err);
  }
}