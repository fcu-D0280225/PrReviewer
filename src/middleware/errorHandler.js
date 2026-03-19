export function errorHandler(err, req, res, _next) {
  console.error(err);
  const status = err.response?.status || err.status || 500;
  const message = err.response?.data?.errors?.[0]?.message || err.message || 'Internal server error';
  res.status(status).json({ error: message });
}
