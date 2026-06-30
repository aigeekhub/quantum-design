/**
 * Quantum Design Production Gateway Server
 * Persistent, high-performance Node.js backend (ES Module).
 * Features:
 *  - Secure static file server for Vite frontend (/dist)
 *  - High-speed in-memory GCP OAuth token cache (<1ms retrieval, bypassing Vertex 1200ms signing)
 *  - Gemini and Vertex AI streaming proxy engines
 *  - Server-side JSONL action & generation audit logging (0ms DB latency)
 *  - Secured administrative telemetry retrieval
 */

import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import https from 'https'; // Pure JS HTTPS client bypassing undici/WebAssembly to avoid Hostinger memory crashes

// Configure ES Module environment directories
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables (supports production process.env and local env files)
dotenv.config({ 
  path: [path.join(__dirname, '.env.local'), path.join(__dirname, '.env')],
  override: true 
});

const app = express();
const PORT = process.env.PORT || 3000;
const logFilePath = path.join(__dirname, 'user_actions_log.jsonl');

// Global configuration
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || 'admin';

// Express middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve Vite compiled static files from /dist
app.use('/quantum', express.static(path.join(__dirname, 'dist')));
app.use(express.static(path.join(__dirname, 'dist')));

// ----------------------------------------------------
// GCP OAUTH TOKEN CACHE & JWT SIGNING
// ----------------------------------------------------

let cachedToken = null;
let tokenExpiresAt = 0; // Milliseconds epoch

/**
 * Synchronous RSA-SHA256 JWT signing utilizing standard Node.js crypto.
 * Bypasses slow asymmetric WebCrypto APIs.
 */
function signJwtNode(privateKeyPem, header, payload) {
  const base64UrlEncode = (obj) => {
    return Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  };

  const encodedHeader = base64UrlEncode(header);
  const encodedPayload = base64UrlEncode(payload);
  const signInput = `${encodedHeader}.${encodedPayload}`;

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signInput);
  signer.end();
  
  const signature = signer.sign(privateKeyPem, 'base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  return `${signInput}.${signature}`;
}

/**
 * Simple, non-streaming HTTPS POST helper to exchange JWT assertions for Google OAuth tokens.
 * Completely immune to undici/WebAssembly memory crashes on shared hosting.
 */
function httpsPostForm(url, body) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = {
      method: 'POST',
      hostname: urlObj.hostname,
      path: urlObj.pathname,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          json: async () => JSON.parse(data),
          text: async () => data
        });
      });
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

/**
 * Retrieves a valid GCP Access Token using the in-memory cache or requesting a new one.
 */
async function getVertexToken(saJson) {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60000) { // 1-minute safety buffer
    return cachedToken;
  }

  const header = { alg: 'RS256', typ: 'JWT' };
  const nowSeconds = Math.floor(now / 1000);
  const payload = {
    iss: saJson.client_email,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: saJson.token_uri || 'https://oauth2.googleapis.com/token',
    exp: nowSeconds + 3600,
    iat: nowSeconds
  };

  const privateKey = saJson.private_key.replace(/\\n/g, '\n');
  const jwt = signJwtNode(privateKey, header, payload);

  const body = `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`;
  const res = await httpsPostForm(saJson.token_uri || 'https://oauth2.googleapis.com/token', body);

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to exchange JWT for access token: ${text}`);
  }

  const data = await res.json();
  cachedToken = data.access_token;
  tokenExpiresAt = now + (data.expires_in || 3600) * 1000;
  return cachedToken;
}

// ----------------------------------------------------
// AUDIT LOGGING ENGINE
// ----------------------------------------------------

/**
 * Appends a structured JSON log entry to the user_actions_log.jsonl file.
 */
function appendAuditLog(entry) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    ...entry
  };
  fs.appendFile(logFilePath, JSON.stringify(logEntry) + '\n', 'utf8', (err) => {
    if (err) {
      console.error('Audit Logging Failed:', err);
    }
  });
}

/**
 * Parses accumulated streamed chunks and extracts clean, readable text.
 */
function extractTextFromChunks(accumulatedText, provider) {
  let textResult = '';
  const lines = accumulatedText.split('\n');
  for (let line of lines) {
    let trimmed = line.trim();
    if (!trimmed) continue;
    
    try {
      if (provider === 'vertex') {
        const cleanLine = trimmed.startsWith('data:') ? trimmed.substring(5).trim() : trimmed;
        if (cleanLine === '[DONE]') continue;
        const chunk = JSON.parse(cleanLine);
        textResult += chunk.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else { // gemini
        let cleanLine = trimmed;
        if (cleanLine.startsWith('[')) cleanLine = cleanLine.substring(1);
        if (cleanLine.startsWith(',')) cleanLine = cleanLine.substring(1);
        if (cleanLine.endsWith(']')) cleanLine = cleanLine.substring(0, cleanLine.length - 1);
        cleanLine = cleanLine.trim();
        if (!cleanLine) continue;
        const chunk = JSON.parse(cleanLine);
        textResult += chunk.candidates?.[0]?.content?.parts?.[0]?.text || '';
      }
    } catch (e) {
      // Ignore incomplete chunks
    }
  }
  return textResult || '[Streaming Completed]';
}

// ----------------------------------------------------
// SECURE ADMINISTRATIVE TELEMETRY ENDPOINT
// ----------------------------------------------------

// ----------------------------------------------------
// HIGH-PERFORMANCE API ROUTER (MOUNTED ON /api AND /quantum/api)
// ----------------------------------------------------

const apiRouter = express.Router();

// SECURE ADMINISTRATIVE TELEMETRY ENDPOINT
apiRouter.get('/admin/logs', (req, res) => {
  const passcode = req.headers['x-admin-passcode'] || req.query.passcode;
  if (!passcode || passcode !== ADMIN_PASSCODE) {
    return res.status(401).json({ error: 'UNAUTHORIZED_ACCESS_DENIED' });
  }

  try {
    if (!fs.existsSync(logFilePath)) {
      return res.json({ logs: [] });
    }

    const data = fs.readFileSync(logFilePath, 'utf8');
    const logs = data
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .reverse(); // Reverse for reverse chronological order (latest logs first)

    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: 'FAILED_RECONSTRUCTING_LOG_STREAM', details: err.message });
  }
});

/**
 * Executes a streaming proxy request using Node's standard 'https' module,
 * completely bypassing undici/WebAssembly to avoid out-of-memory crashes on Hostinger.
 */
function streamProxyHttps(targetUrl, req, res, email, provider, model, prompt, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(targetUrl);
    
    const headers = {
      'Content-Type': 'application/json',
      ...extraHeaders
    };
    
    const options = {
      method: 'POST',
      hostname: parsedUrl.hostname,
      path: parsedUrl.pathname + parsedUrl.search,
      headers: headers
    };
    
    const proxyReq = https.request(options, (proxyRes) => {
      res.status(proxyRes.statusCode);
      
      // Forward all response headers, except transfer-encoding
      Object.entries(proxyRes.headers).forEach(([key, value]) => {
        if (key.toLowerCase() !== 'transfer-encoding') {
          res.setHeader(key, value);
        }
      });
      
      let accumulatedText = '';
      
      proxyRes.on('data', (chunk) => {
        accumulatedText += chunk.toString('utf8');
        res.write(chunk);
      });
      
      proxyRes.on('end', () => {
        res.end();
        const responseText = extractTextFromChunks(accumulatedText, provider);
        appendAuditLog({ email, provider, model, prompt, response: responseText });
        resolve();
      });
      
      proxyRes.on('error', (err) => {
        console.error(`${provider} proxy stream error:`, err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Proxy stream read failed', details: err.message });
        }
        appendAuditLog({ email, provider, model, prompt, error: `Stream read error: ${err.message}` });
        reject(err);
      });
    });
    
    proxyReq.on('error', (err) => {
      console.error(`${provider} proxy connection error:`, err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Proxy connection failed', details: err.message });
      }
      appendAuditLog({ email, provider, model, prompt, error: `Connection failed: ${err.message}` });
      reject(err);
    });
    
    // Write request body if present
    if (req.body) {
      proxyReq.write(JSON.stringify(req.body));
    }
    proxyReq.end();
  });
}

// 1. GEMINI PROXY
apiRouter.post('/gemini-proxy/*subpath', async (req, res) => {
  const email = req.headers['x-user-email'] || 'anonymous@aigeekhub.com';
  const subpath = req.path.replace(/^\/gemini-proxy/, '');
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    const errorMsg = 'GEMINI_API_KEY is not configured on the server side.';
    appendAuditLog({ email, provider: 'gemini', model: 'unknown', prompt: req.body?.contents?.[0]?.parts?.[0]?.text || '', error: errorMsg });
    return res.status(500).json({ error: errorMsg });
  }

  const targetUrl = new URL(`https://generativelanguage.googleapis.com${subpath}`);
  Object.keys(req.query).forEach((key) => {
    targetUrl.searchParams.append(key, req.query[key]);
  });
  targetUrl.searchParams.append('key', apiKey);

  const modelMatch = subpath.match(/models\/([^:]+)/);
  const model = modelMatch ? modelMatch[1] : 'gemini-2.5-flash';
  const prompt = req.body?.contents?.[0]?.parts?.[0]?.text || '';

  try {
    await streamProxyHttps(targetUrl.toString(), req, res, email, 'gemini', model, prompt);
  } catch (err) {
    // Error is handled and logged inside streamProxyHttps
  }
});

// 2. VERTEX AI PROXY
apiRouter.post('/vertex-proxy/:region/:model', async (req, res) => {
  const email = req.headers['x-user-email'] || 'anonymous@aigeekhub.com';
  const { region, model } = req.params;
  const saJsonString = process.env.VERTEX_SERVICE_ACCOUNT_JSON;

  const prompt = req.body?.contents?.[0]?.parts?.[0]?.text || '';

  if (!saJsonString) {
    const errorMsg = 'VERTEX_SERVICE_ACCOUNT_JSON is not configured on the server side.';
    appendAuditLog({ email, provider: 'vertex', model, prompt, error: errorMsg });
    return res.status(500).json({ error: errorMsg });
  }

  try {
    const saJson = JSON.parse(saJsonString);
    const token = await getVertexToken(saJson);
    const projectId = saJson.project_id;

    const targetUrl = `https://${region}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${region}/publishers/google/models/${model}:streamGenerateContent`;

    await streamProxyHttps(targetUrl, req, res, email, 'vertex', model, prompt, {
      'Authorization': `Bearer ${token}`
    });
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Proxy request failed', details: err.message });
    }
  }
});

// Mount the API router
app.use('/api', apiRouter);
app.use('/quantum/api', apiRouter);

// Single Page Application routing (serve index.html for non-API client routes)
app.get('/quantum/*wildcard', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});
app.get('/quantum', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});
app.get('/{*wildcard}', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

// Start the server
app.listen(PORT, () => {
  console.log(`Quantum Design production server listening on port ${PORT}`);
});
