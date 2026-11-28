export const dashboard = {
  label: 'Dense SaaS Dashboard',
  hostname: 'ops.harbor.test',
  title: 'Workspace overview',
  description: 'Harbor Operations',
  content: `
<header class="site-nav"><strong class="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#0d9488"/><path d="M8 18h16l-5 6h-6zm7-11v9l7-1z" fill="#fff"/></svg> Harbor</strong><nav><a href="#activity">Activity</a><a href="#service-list">Services</a></nav><button data-action="new-report">New report</button></header>
<main class="site-wrap dashboard">
  <p class="eyebrow">OPERATIONS / WORKSPACE</p><h1>Workspace overview</h1>
  <p class="lede">Request volume, service health, and recent changes across your production services.</p>
  <div class="kpis">
    <section class="card"><small>Requests</small><h2>84,216</h2><p class="badge">+8.4%</p></section>
    <section class="card"><small>p95 latency</small><h2>182 ms</h2><p class="badge">Within target</p></section>
    <section class="card"><small>Uptime</small><h2>99.98%</h2><p class="badge">Last 7 days</p></section>
  </div>
  <section id="activity" class="card"><div class="fixture-row"><h2>Traffic by day</h2><label>Range <select><option>Last 7 days</option><option>Last 30 days</option></select></label></div>
    <svg class="chart" viewBox="0 0 530 137" role="img" aria-label="Traffic rises across the seven-day period">
      <path d="M0 30h530M0 64h530M0 98h530" stroke="#888" stroke-opacity=".4"/>
      <path d="M0 117 70 107 145 112 222 78 303 92 381 54 455 69 530 23v114H0Z" fill="#60a5fa" fill-opacity=".29"/>
      <path d="M0 117 70 107 145 112 222 78 303 92 381 54 455 69 530 23" fill="none" stroke="#2563eb" stroke-width="4"/>
      <circle cx="381" cy="54" r="5" fill="#f97316"/><circle cx="530" cy="23" r="5" fill="#10b981"/>
    </svg></section>
  <section id="service-list" class="card"><div class="fixture-row"><h2>Services</h2><button data-action="new-report">Report a change</button></div>
    <div class="table-wrap"><table><thead><tr><th>Service</th><th>Environment</th><th>Status</th><th>Last deploy</th></tr></thead>
    <tbody><tr><td>API gateway</td><td>Production</td><td><span class="badge">Healthy</span></td><td>14 min ago</td></tr>
    <tr><td>Billing jobs</td><td>Production</td><td><span class="badge">Healthy</span></td><td>2 hours ago</td></tr>
    <tr><td>Events worker</td><td>Staging</td><td><span class="badge warning">Review</span></td><td>Yesterday</td></tr></tbody></table></div>
  </section>
</main>
<dialog id="new-report"><h2>New report</h2><form data-fixture-form><label>Report title <input name="report" placeholder="Weekly operations summary" required></label><label>Recipients <input name="email" type="email" placeholder="team@example.com"></label><button type="submit">Create report</button><button data-action="close" type="button">Cancel</button><p role="status"></p></form></dialog>`,
} as const
