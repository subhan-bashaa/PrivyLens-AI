import pool from './src/config/db.js';

async function manageDatabase() {
  const action = process.argv[2];
  const target = process.argv[3];

  try {
    // 1. Delete user command
    if (action === 'delete-user' || action === 'delete_user') {
      if (!target) {
        console.log('\n❌ Please provide an email or user ID to delete:');
        console.log('   npm run db:view delete-user <email_or_id>\n');
        return;
      }

      console.log(`\nDeleting user: "${target}"...`);
      const deleteRes = await pool.query(
        `DELETE FROM users WHERE email = $1 OR id::text = $1 RETURNING id, email, name`,
        [target]
      );

      if (deleteRes.rowCount === 0) {
        console.log(`⚠️ No user found matching: "${target}".\n`);
      } else {
        console.log(`✅ Successfully deleted user:`);
        console.table(deleteRes.rows);
      }
      return;
    }

    // 2. Custom SQL query
    if (action === 'sql' || action === 'query') {
      if (!target) {
        console.log('\n❌ Please provide a SQL query to execute:');
        console.log('   node viewDb.js sql "SELECT * FROM users;"\n');
        return;
      }
      console.log(`\nExecuting SQL: ${target}\n`);
      const sqlRes = await pool.query(target);
      if (sqlRes.rows) {
        console.table(sqlRes.rows);
        console.log(`Returned ${sqlRes.rows.length} row(s).\n`);
      } else {
        console.log(`Query executed. Affected rows: ${sqlRes.rowCount}\n`);
      }
      return;
    }

    // 3. Inspect specific table
    if (action) {
      console.log(`\n========================================`);
      console.log(`  CONTENT OF TABLE: "${action}"`);
      console.log(`========================================\n`);

      const rowsRes = await pool.query(`SELECT * FROM "${action}" LIMIT 50;`);
      if (rowsRes.rows.length === 0) {
        console.log(`Table "${action}" is currently empty (0 rows).\n`);
      } else {
        console.table(rowsRes.rows);
        console.log(`\nShowing ${rowsRes.rows.length} row(s) from "${action}".\n`);
      }
      return;
    }

    // 4. Default: Overview of all tables
    console.log(`\n========================================`);
    console.log(`  PRIVYLENS AI DATABASE OVERVIEW`);
    console.log(`========================================\n`);

    const tablesRes = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `);

    const summary = [];
    for (const row of tablesRes.rows) {
      const countRes = await pool.query(`SELECT COUNT(*) as count FROM "${row.table_name}"`);
      const colRes = await pool.query(`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = '${row.table_name}'
      `);
      summary.push({
        'Table Name': row.table_name,
        'Total Rows': parseInt(countRes.rows[0].count, 10),
        'Columns Count': colRes.rows.length,
        'Sample Columns': colRes.rows.slice(0, 3).map(c => c.column_name).join(', ') + '...'
      });
    }

    console.table(summary);
    console.log('\n💡 Convenient Commands:');
    console.log('   View table rows:     node viewDb.js <table_name>       (e.g., node viewDb.js users)');
    console.log('   Delete user:         node viewDb.js delete-user <email_or_id>');
    console.log('   Run custom SQL:      node viewDb.js sql "SELECT * FROM users"\n');

  } catch (err) {
    console.error('Database Error:', err);
  } finally {
    await pool.end();
  }
}

manageDatabase();
