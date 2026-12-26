// Clears what is no longer needed: uploads never finished, and ended sessions, links and counts.
export async function cleanup(db, files) {
  const { rows } = await db.query(`DELETE FROM documents WHERE NOT ready AND created_at < now() - interval '1 day' RETURNING id, client_id, parts`);
  for (const d of rows) for (let n = 0; n < d.parts; n++) await files.remove(`${d.client_id}/${d.id}/${n}`);
  await db.query('DELETE FROM rate_limits WHERE resets_at < now()');
  await db.query('DELETE FROM sessions WHERE expires_at < now()');
  await db.query('DELETE FROM links WHERE expires_at < now()');
  return rows.length;
}
