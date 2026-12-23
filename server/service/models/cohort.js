import { withTransaction } from "../../components/mysql.js";

export async function getTablesWithColumn(mysql, column, schema) {
  const tables = await mysql.query(
    `select distinct c.table_name as name
        from information_schema.COLUMNS c
            left join information_schema.tables t on (
                t.TABLE_NAME = c.TABLE_NAME and
                t.TABLE_SCHEMA = c.TABLE_SCHEMA
            )
        where 
            c.COLUMN_NAME = ? and 
            t.TABLE_TYPE != 'VIEW' and 
            t.TABLE_SCHEMA = ?`,
    [column, schema],
  );
  return tables.map((t) => t.name);
}

export async function getCohort(mysql, id) {
  const [cohort] = await mysql.query(`SELECT * FROM cohort WHERE id = ?`, id);

  if (!cohort) throw new Error(`Invalid cohort: ${id}`);

  // look for tables with references to cohort(cohort_id)
  const restrictedTables = ["cohort_user_mapping"];
  const tables = (await getTablesWithColumn(mysql, "cohort_id", "cedcd")).filter((t) => !restrictedTables.includes(t));

  for (let table of tables) {
    cohort[table] = await mysql.query(`SELECT * FROM ?? WHERE cohort_id = ?`, [table, id]);
  }

  return cohort;
}

export function approveCohort(mysql, id, userId) {
  return withTransaction(mysql, async ({ query }) => {
    const [target] = await query("SELECT acronym FROM cohort WHERE id = ?", [id]);
    if (!target) throw new Error("Missing review cohort");

    // Lock the published version before the replacement, just like a draft copy.
    await query(
      "UPDATE cohort SET status = 'archived', update_time = NOW() WHERE acronym = ? AND status = 'published'",
      [target.acronym],
    );
    const result = await query(
      `UPDATE cohort SET status = 'published', outdated = 0, outdated_reminder = 0,
          publish_by = ?, publish_time = NOW(), update_time = NOW()
       WHERE id = ? AND acronym = ? AND status IN ('submitted', 'in review')`,
      [userId, id, target.acronym],
    );
    if (result.affectedRows !== 1) throw new Error("Cohort is no longer in review");
    await query("INSERT INTO cohort_activity_log (cohort_id, user_id, activity) VALUES (?, ?, 'published')", [
      id,
      userId,
    ]);
    return true;
  });
}

export function saveCohort(mysql, body, id, user) {
  return withTransaction(mysql, (transaction) => writeCohort(transaction, body, id, user));
}

async function writeCohort(mysql, body, id, user) {
  const restrictedTables = ["cohort_user_mapping"];
  const userIdTables = ["cohort_activity_log"];

  // look for tables with references to cohort(cohort_id)
  const tables = (await getTablesWithColumn(mysql, "cohort_id", "cedcd")).filter((t) => !restrictedTables.includes(t));

  const results = await mysql.upsert({
    table: "cohort",
    record: {
      ...body,
      id: id || undefined,
      create_time: undefined,
      update_time: new Date(),
      publish_by: undefined,
    },
  });

  // if inserting a new cohort, preserve the insertId
  if (id === undefined && results.insertId) id = results.insertId;

  if (!id) throw new Error("Cohort insert did not return an ID");
  // Related records participate in the same transaction as the parent.
  for (const table of tables) {
    let records = body[table] || [];
    if (!Array.isArray(records)) records = [records];

    // upsert records, if provided
    for (const record of records) {
      let params = {
        ...record,
        id: undefined,
        cohort_id: id,
        create_time: undefined,
        update_time: new Date(),
      };

      if (userIdTables.includes(table)) {
        params.user_id = user ? user.id : undefined;
      }

      await mysql.upsert({
        table,
        record: params,
      });
    }
  }
  return { id };
}
