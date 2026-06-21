import { sign } from 'hono/jwt';

async function generate() {
    const token = await sign({
        id: 1,
        role: 'admin',
        email: 'admin@kida-iq.com',
        exp: Math.floor(Date.now() / 1000) + (8 * 60 * 60)
    }, 'ضع_هنا_مفتاحك_السري', 'HS256');
    console.log(token);
}
generate();
