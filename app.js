// State management
let state = {
  completedThp: 510,
  targetThp: 700,
  sprintDays: 4,
  clientName: 'Openreach / Altnets Build Team',
  polygonName: 'Polygon B2 - Sector 4',
  completedStreets: ['High Street', 'Church Lane', 'Meadow Way']
};

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
  bindInputs();
  calculateAndRender();
  setupFileUpload();
});

function bindInputs() {
  document.getElementById('manualThp').addEventListener('input', (e) => {
    state.completedThp = parseInt(e.target.value) || 0;
    calculateAndRender();
  });

  document.getElementById('targetThp').addEventListener('input', (e) => {
    state.targetThp = parseInt(e.target.value) || 700;
    calculateAndRender();
  });

  document.getElementById('sprintDays').addEventListener('input', (e) => {
    state.sprintDays = parseInt(e.target.value) || 1;
    calculateAndRender();
  });

  document.getElementById('clientName').addEventListener('input', (e) => {
    state.clientName = e.target.value || 'Client';
    calculateAndRender();
  });

  document.getElementById('polygonName').addEventListener('input', (e) => {
    state.polygonName = e.target.value || 'Build Area';
    calculateAndRender();
  });
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

  event.target.classList.add('active');
  document.getElementById(tabId).classList.add('active');
}

function applyManualData() {
  const streetsInput = document.getElementById('manualStreets').value;
  state.completedStreets = streetsInput.split(',').map(s => s.trim()).filter(s => s.length > 0);
  calculateAndRender();
}

function calculateAndRender() {
  const remainingThp = Math.max(0, state.targetThp - state.completedThp);
  const targetPct = ((state.completedThp / state.targetThp) * 100).toFixed(1);
  const requiredPace = (remainingThp / Math.max(1, state.sprintDays)).toFixed(0);

  // Update UI Elements
  document.getElementById('completedThpVal').innerText = state.completedThp;
  document.getElementById('targetPctVal').innerText = `${targetPct}% of ${state.targetThp} Target`;
  document.getElementById('daysLeftVal').innerText = state.sprintDays;
  document.getElementById('paceVal').innerText = requiredPace;

  // Generate Email Text
  const emailText = generateClientEmail(targetPct, remainingThp, requiredPace);
  document.getElementById('emailText').innerText = emailText;
}

function generateClientEmail(targetPct, remainingThp, requiredPace) {
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const streetsList = state.completedStreets.map(s => `  • ${s}`).join('\n');

  return `SUBJECT: FTTP Build Progress Update - ${state.polygonName} [${state.completedThp} / ${state.targetThp} THP]

Hi ${state.clientName},

Please find below the bi-weekly FTTP build and Target Homes Passed (THP) progress update for ${state.polygonName} as of ${today}:

--------------------------------------------------
📊 BI-WEEKLY SPRINT SUMMARY
--------------------------------------------------
• Bi-Weekly Target:          ${state.targetThp} THP
• Completed to Date:         ${state.completedThp} THP (${targetPct}% Achieved)
• Remaining to Target:       ${remainingThp} THP
• Sprint Days Remaining:     ${state.sprintDays} Days
• Required Daily Velocity:   ${requiredPace} THP / day

--------------------------------------------------
🛣️ COMPLETED STREETS & SECTORS (QGIS VERIFIED)
--------------------------------------------------
${streetsList || '  • Active Sector Cable Laying & Splicing In Progress'}

--------------------------------------------------
🔧 OPERATIONAL STATUS & NEXT STEPS
--------------------------------------------------
• Civils & Duct Prep: Duct clearance and chamber inspections complete across active routes.
• Cabling & Splicing: Fiber pulling teams on track to meet final sprint target.
• Optical Testing: OTDR traces verified against client light-speed specs.

Let me know if you need any additional QGIS map redline exports or detailed test packs.

Best regards,

Liam
Project Manager | FTTP Delivery`;
}

function setupFileUpload() {
  const fileInput = document.getElementById('fileInput');
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target.result;
        if (file.name.endsWith('.json') || file.name.endsWith('.geojson')) {
          parseGeoJSON(JSON.parse(content));
        } else if (file.name.endsWith('.csv')) {
          parseCSV(content);
        }
      } catch (err) {
        alert('Error parsing file. Please ensure it is a valid GeoJSON or CSV file.');
      }
    };
    reader.readAsText(file);
  });
}

function parseGeoJSON(data) {
  if (data.features && Array.isArray(data.features)) {
    const count = data.features.length;
    state.completedThp = count;
    document.getElementById('manualThp').value = count;
    
    // Extract street names if present in properties
    const streets = new Set();
    data.features.forEach(f => {
      if (f.properties && (f.properties.street || f.properties.road || f.properties.street_name)) {
        streets.add(f.properties.street || f.properties.road || f.properties.street_name);
      }
    });
    
    if (streets.size > 0) {
      state.completedStreets = Array.from(streets);
      document.getElementById('manualStreets').value = state.completedStreets.join(', ');
    }
    
    calculateAndRender();
    alert(`Successfully imported QGIS Layer! Loaded ${count} completed premises.`);
  }
}

function parseCSV(text) {
  const lines = text.trim().split('\n');
  if (lines.length > 1) {
    const count = lines.length - 1; // Exclude header
    state.completedThp = count;
    document.getElementById('manualThp').value = count;
    calculateAndRender();
    alert(`Loaded ${count} records from CSV.`);
  }
}

function copyEmailText() {
  const emailText = document.getElementById('emailText').innerText;
  navigator.clipboard.writeText(emailText).then(() => {
    alert('Client update email copied to clipboard!');
  }).catch(() => {
    alert('Failed to copy. Please select the text manually.');
  });
}