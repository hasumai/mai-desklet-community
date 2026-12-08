'use strict';
class QuotaError extends Error {
  constructor(code) { super(code); this.code = code; }
}
module.exports = { QuotaError };
