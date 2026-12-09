'use strict';
function days(value) { if (value === undefined) return 2; if (!Number.isInteger(value) || value < 1 || value > 30) throw new Error('回查范围须为 1 至 30 天'); return value; }
module.exports = { days };
