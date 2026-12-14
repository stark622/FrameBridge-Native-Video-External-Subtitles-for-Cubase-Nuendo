import { publicAnalyticsUrl, validEntryId } from './landing-source.js';

// Replaying the same delivery must not duplicate clicks or playback.
export async function recordEvents(db, site, delivery, rows) {
  const columns = '(ts,sid,path,lang,ev,val,os,br,dev,country,ref,bot)';
  const base = 'INSERT INTO events ' + columns;
  if (!validEntryId(delivery)) {
    const plain = db.prepare(base + ' VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
    return db.batch(rows.map((values) => plain.bind(...values)));
  }

  const insert = db.prepare(base + ' SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM event_deliveries WHERE site=? AND id=?)');
  const statements = rows.map((values) => insert.bind(...values, site, delivery));
  statements.push(db.prepare('INSERT OR IGNORE INTO event_deliveries (site,id) VALUES (?,?)').bind(site, delivery));
  return db.batch(statements);
}

export function actionDestination(ev, value) {
  return ev === 'pv' || ev === 'dl' ? '' : publicAnalyticsUrl(value);
}
