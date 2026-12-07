const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
test('API resolves Prisma through the normal module path, without preferring a legacy backend client', () => {
  const source = fs.readFileSync('apps/api/lib/prisma.cjs', 'utf8');
  const calls = [];
  const Client = class {};
  const context = { require: name => { calls.push(name); return { PrismaClient: Client }; } };
  vm.runInNewContext(source.slice(0, source.indexOf('const bcrypt')), context);
  assert.deepEqual(calls, ['@prisma/client']);
});
