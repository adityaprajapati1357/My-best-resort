import 'dotenv/config';
import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import { pool } from '../src/config/db.js';

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (answer) => { rl.close(); resolve(answer.trim()); }));
}

function askHidden(question) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') return ask(`${question} (input will be visible): `);
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    let value = '';
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    const onData = (buffer) => {
      const input = buffer.toString('utf8');
      for (const character of input) {
        if (character === '\u0003') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          reject(new Error('Admin creation cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          value = value.slice(0, -1);
          continue;
        }
        if (character >= ' ' && character !== '\u007f') value += character;
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  const fullName = await ask('Full name: ');
  const email = (await ask('Email: ')).toLowerCase();
  const password = await askHidden('Password (minimum 12 characters, input hidden): ');
  const confirmPassword = await askHidden('Confirm password: ');
  if (!fullName || fullName.length > 120) throw new Error('Full name is required (maximum 120 characters).');
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 255) throw new Error('Enter a valid email address.');
  if (password.length < 12 || password.length > 200) throw new Error('Password must be between 12 and 200 characters.');
  if (password !== confirmPassword) throw new Error('Passwords do not match.');

  const existing = await pool.query('SELECT id FROM admin_users WHERE LOWER(email)=LOWER($1)', [email]);
  if (existing.rowCount) throw new Error('An admin with this email already exists. Ask an owner to manage the account.');

  const passwordHash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    `INSERT INTO admin_users (full_name, email, password_hash, role)
     VALUES ($1, $2, $3, 'owner')
     RETURNING id, full_name, email, role, created_at`,
    [fullName, email, passwordHash],
  );
  console.log('\nOwner account created successfully:');
  console.table(result.rows.map(({ id, full_name, email: accountEmail, role }) => ({ id, full_name, email: accountEmail, role })));
}

main()
  .catch((error) => { console.error(`Admin creation failed: ${error.message}`); process.exitCode = 1; })
  .finally(async () => { await pool.end().catch(() => {}); });
