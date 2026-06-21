const jwt = require('jsonwebtoken');

const token = jwt.sign({
    id: 1,
    role: 'admin',
    email: 'admin@kida-iq.com',
    exp: Math.floor(Date.now() / 1000) + (8 * 60 * 60)
}, 'ضع_هنا_مفتاحك_السري');

console.log(token);
