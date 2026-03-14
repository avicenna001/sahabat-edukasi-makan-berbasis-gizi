// --- State Management ---
let userProfile = JSON.parse(localStorage.getItem('userProfile')) || {
    weight: 70, height: 170, age: 25, gender: 'male', activity: 1.2, goal: 'maintain',
    targetCalories: 2000, macros: { prot: 150, carb: 250, fat: 65 }
};

let foodLogs = JSON.parse(localStorage.getItem('foodLogs')) || [];
let conversationHistory = [];
let selectedFile = null;

// Helper untuk mendapatkan tanggal hari ini berformat YYYY-MM-DD sesuai zona waktu lokal
const getTodayDateStr = () => {
    const tzoffset = (new Date()).getTimezoneOffset() * 60000;
    return (new Date(Date.now() - tzoffset)).toISOString().split('T')[0];
};

// --- Chart Instances ---
let macroChart, progressChart;

// --- Initialize App ---
document.addEventListener('DOMContentLoaded', () => {
    updateDashboard();
    initCharts();
    setupNavigation();
    setupEventListeners();
    document.getElementById('current-date').textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
});

function setupNavigation() {
    const navItems = document.querySelectorAll('.nav-links li');
    const pages = document.querySelectorAll('.page');

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const target = item.getAttribute('data-target');
            navItems.forEach(i => i.classList.remove('active'));
            pages.forEach(p => p.classList.remove('active'));
            
            item.classList.add('active');
            document.getElementById(target).classList.add('active');
        });
    });
}

function setupEventListeners() {
    // Profile Save
    document.getElementById('btn-save-profile').addEventListener('click', calculateHealthMetrics);

    // Modal Controls
    const modal = document.getElementById('meal-modal');
    document.getElementById('btn-add-meal').addEventListener('click', () => {
        document.getElementById('modal-title').textContent = "Tambah Catatan Makan";
        document.getElementById('edit-id').value = '';
        document.getElementById('food-date').value = getTodayDateStr();
        modal.classList.remove('hidden');
    });
    document.getElementById('btn-close-modal').addEventListener('click', () => modal.classList.add('hidden'));

    // Submit Meal
    document.getElementById('btn-submit-meal').addEventListener('click', addFoodLog);

    // Chatbot
    document.getElementById('chat-form').addEventListener('submit', handleChat);
    document.getElementById('image-upload').addEventListener('change', handleFileSelect);
    document.getElementById('doc-upload').addEventListener('change', handleFileSelect);
}

// --- File Handling for Chatbot ---
function handleFileSelect(e) {
    // Hanya izinkan satu file pada satu waktu
    const otherInputId = e.target.id === 'image-upload' ? 'doc-upload' : 'image-upload';
    document.getElementById(otherInputId).value = ''; // Kosongkan input lain

    const file = e.target.files[0];
    if (file) {
        selectedFile = {
            file: file,
            type: file.type.startsWith('image/') ? 'image' : 'document'
        };
        displayFilePreview(file.name);
    } else {
        clearFilePreview();
    }
}

function displayFilePreview(fileName) {
    const previewContainer = document.getElementById('file-preview-container');
    previewContainer.innerHTML = `
        <span class="file-preview-name"><i data-lucide="file-check-2" style="width:16px; height:16px; vertical-align: middle; margin-right: 5px;"></i>${fileName}</span>
        <button id="btn-remove-file" title="Hapus file">&times;</button>
    `;
    lucide.createIcons(); // Render ulang ikon Lucide
    previewContainer.classList.remove('hidden');

    document.getElementById('btn-remove-file').addEventListener('click', clearFilePreview);
}

function clearFilePreview() {
    selectedFile = null;
    document.getElementById('image-upload').value = '';
    document.getElementById('doc-upload').value = '';
    const previewContainer = document.getElementById('file-preview-container');
    previewContainer.classList.add('hidden');
    previewContainer.innerHTML = '';
}

// --- Feature 1: Chatbot ---
async function handleChat(e) {
    e.preventDefault();
    const input = document.getElementById('user-input');
    const promptText = input.value.trim();

    if (!promptText && !selectedFile) return; // Harus ada teks atau file

    // Tampilkan pesan user di chat box
    if (promptText) {
        appendChatMessage('user', promptText);
    }
    if (selectedFile) {
        appendChatMessage('user', `[Mengunggah: ${selectedFile.file.name}]`);
    }

    input.value = '';
    const thinkingMsg = appendChatMessage('bot', 'Sedang berpikir...');

    try {
        let endpoint;
        let body;
        const headers = {};

        if (selectedFile) {
            endpoint = selectedFile.type === 'image' ? '/api/chat-image' : '/api/chat-document';
            const formData = new FormData();
            formData.append('prompt', promptText);
            formData.append(selectedFile.type, selectedFile.file);
            body = formData;
            // Jangan set Content-Type, browser akan menanganinya untuk FormData
        } else {
            endpoint = '/api/chat';
            conversationHistory.push({ role: 'user', text: promptText });
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify({ conversation: conversationHistory });
        }

        const response = await fetch(endpoint, {
            method: 'POST',
            headers: headers,
            body: body
        });

        clearFilePreview(); // Hapus file setelah dikirim

        const data = await response.json();
        if (response.ok && data.result) {
            let formattedText = data.result
                .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
            thinkingMsg.innerHTML = formattedText;

            // Hanya update histori dan tampilkan shortcut untuk chat teks biasa
            if (endpoint === '/api/chat') {
                conversationHistory.push({ role: 'bot', text: data.result });

                // Fitur Shortcut: Ekstrak Kalori & Makro dari Jawaban AI
                const calMatch = data.result.match(/kalori[^\d]*?(\d+)/i);
                const protMatch = data.result.match(/protein[^\d]*?(\d+)/i);
                const carbMatch = (data.result.match(/karbohidrat[^\d]*?(\d+)/i) || data.result.match(/karbo[^\d]*?(\d+)/i));
                const fatMatch = data.result.match(/lemak[^\d]*?(\d+)/i);

                if (calMatch) {
                    const c = calMatch[1];
                    const p = protMatch ? protMatch[1] : 0;
                    const cb = carbMatch ? carbMatch[1] : 0;
                    const f = fatMatch ? fatMatch[1] : 0;

                    const shortcutBtn = document.createElement('button');
                    shortcutBtn.className = 'btn-secondary mt-2 shortcut-btn';
                    shortcutBtn.style.cssText = "display:block; margin-top:10px; font-size: 0.85rem; padding: 6px 12px;";
                    shortcutBtn.innerHTML = '<i class="fas fa-plus"></i> Catat Makanan Ini ke Diary';
                    shortcutBtn.onclick = () => openModalWithData('', c, p, cb, f);
                    thinkingMsg.appendChild(shortcutBtn);
                }
            }
        } else {
            thinkingMsg.textContent = data.error || "Maaf, terjadi kesalahan.";
        }
    } catch (err) {
        thinkingMsg.textContent = "Gagal terhubung ke server.";
        clearFilePreview(); // Hapus juga jika error
    }
}

function appendChatMessage(role, text) {
    const chatBox = document.getElementById('chat-box');
    const div = document.createElement('div');
    div.className = `message ${role}`;
    div.textContent = text;
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
    return div;
}

// --- Feature 2: Health Calculators ---
function calculateHealthMetrics() {
    const w = parseFloat(document.getElementById('weight').value);
    const h = parseFloat(document.getElementById('height').value);
    const a = parseInt(document.getElementById('age').value);
    const g = document.getElementById('gender').value;
    const act = parseFloat(document.getElementById('activity').value);
    const goal = document.getElementById('goal').value;

    if (!w || !h || !a) return alert("Mohon lengkapi data profil!");

    const bmi = w / ((h / 100) ** 2);
    let bmiCat = "";
    if (bmi < 18.5) bmiCat = "Kekurangan Berat Badan";
    else if (bmi < 25) bmiCat = "Normal (Ideal)";
    else if (bmi < 30) bmiCat = "Kelebihan Berat Badan";
    else bmiCat = "Obesitas";

    let bmr = (10 * w) + (6.25 * h) - (5 * a);
    bmr = g === 'male' ? bmr + 5 : bmr - 161;

    let tdee = bmr * act;
    if (goal === 'lose') tdee -= 500;
    if (goal === 'gain') tdee += 500;

    userProfile = {
        weight: w, height: h, age: a, gender: g, activity: act, goal: goal,
        targetCalories: Math.round(tdee),
        macros: {
            prot: Math.round((tdee * 0.25) / 4),
            carb: Math.round((tdee * 0.50) / 4),
            fat: Math.round((tdee * 0.25) / 9)
        }
    };

    localStorage.setItem('userProfile', JSON.stringify(userProfile));
    
    const resBox = document.getElementById('result-bmi');
    resBox.classList.remove('hidden');
    document.getElementById('bmi-text').innerHTML = `BMI Anda: <strong>${bmi.toFixed(1)}</strong> (${bmiCat})`;
    document.getElementById('bmr-text').innerHTML = `BMR (Kebutuhan Basal): <strong>${Math.round(bmr)} kcal</strong>`;
    document.getElementById('tdee-text').innerHTML = `TDEE (Total Energi Harian): <strong>${Math.round(bmr * act)} kcal</strong>`;
    document.getElementById('target-text').innerHTML = `Target Kalori Anda: <strong>${userProfile.targetCalories} kcal</strong>`;
    
    updateDashboard();
}

// Helper untuk membuka modal dari shortcut Chatbot
window.openModalWithData = (name, cal, p, c, f) => {
    document.getElementById('modal-title').textContent = "Catat dari Ahli Gizi";
    document.getElementById('edit-id').value = '';
    document.getElementById('food-date').value = getTodayDateStr();
    document.getElementById('food-name').value = name;
    document.getElementById('food-cal').value = cal;
    document.getElementById('food-prot').value = p;
    document.getElementById('food-carb').value = c;
    document.getElementById('food-fat').value = f;
    document.getElementById('meal-modal').classList.remove('hidden');
};

// --- Feature 3: Food Diary (CRUD) ---
function addFoodLog() {
    const editId = document.getElementById('edit-id').value;
    const date = document.getElementById('food-date').value || getTodayDateStr();
    const name = document.getElementById('food-name').value;
    const cal = parseInt(document.getElementById('food-cal').value) || 0;
    const cat = document.getElementById('food-category').value;
    const p = parseInt(document.getElementById('food-prot').value) || 0;
    const c = parseInt(document.getElementById('food-carb').value) || 0;
    const f = parseInt(document.getElementById('food-fat').value) || 0;

    if (!name) return alert("Masukkan nama makanan!");

    if (editId) {
        // Mode Update
        const index = foodLogs.findIndex(l => l.id == editId);
        if (index !== -1) {
            foodLogs[index] = { ...foodLogs[index], date, name, cal, cat, p, c, f };
        }
    } else {
        // Mode Create
        const entry = { id: Date.now(), date, name, cal, cat, p, c, f, time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) };
        foodLogs.unshift(entry);
    }

    localStorage.setItem('foodLogs', JSON.stringify(foodLogs));

    document.getElementById('meal-modal').classList.add('hidden');
    ['edit-id', 'food-name', 'food-cal', 'food-prot', 'food-carb', 'food-fat'].forEach(id => document.getElementById(id).value = '');
    
    updateDashboard();
}

function renderDiary() {
    const list = document.getElementById('meal-list');
    list.innerHTML = foodLogs.length === 0 ? '<p style="text-align:center; color:#888;">Belum ada catatan.</p>' : '';
    
    // Sortir urutan by tanggal terbaru, lalu waktu
    const sortedLogs = [...foodLogs].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    sortedLogs.forEach(log => {
        const item = document.createElement('div');
        item.className = 'timeline-item card';
        
        const dateObj = log.date ? new Date(log.date) : new Date();
        const dateStr = dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

        item.innerHTML = `
            <div class="time">${dateStr} | ${log.time} - ${log.cat}</div>
            <div class="content" style="flex:1; margin-left: 15px;">
                <strong>${log.name}</strong>
                <p style="font-size:0.9rem; color:#666;">${log.cal} kcal | P: ${log.p}g, C: ${log.c}g, L: ${log.f}g</p>
            </div>
            <div class="actions" style="display:flex; gap:8px;">
                <button class="btn-edit" onclick="editLog(${log.id})" title="Edit" style="background:#f59e0b; color:white; border:none; width:32px; height:32px; border-radius:6px; cursor:pointer;"><i class="fas fa-pen"></i></button>
                <button class="btn-delete" onclick="deleteLog(${log.id})" title="Hapus" style="background:#ef4444; color:white; border:none; width:32px; height:32px; border-radius:6px; cursor:pointer;"><i class="fas fa-trash"></i></button>
            </div>
        `;
        list.appendChild(item);
    });
}

window.editLog = (id) => {
    const log = foodLogs.find(l => l.id === id);
    if (!log) return;
    
    document.getElementById('modal-title').textContent = "Edit Catatan Makan";
    document.getElementById('edit-id').value = log.id;
    document.getElementById('food-date').value = log.date || getTodayDateStr();
    document.getElementById('food-name').value = log.name;
    document.getElementById('food-cal').value = log.cal;
    document.getElementById('food-category').value = log.cat;
    document.getElementById('food-prot').value = log.p;
    document.getElementById('food-carb').value = log.c;
    document.getElementById('food-fat').value = log.f;
    
    document.getElementById('meal-modal').classList.remove('hidden');
};

window.deleteLog = (id) => {
    if(!confirm("Hapus catatan ini?")) return;
    foodLogs = foodLogs.filter(l => l.id !== id);
    localStorage.setItem('foodLogs', JSON.stringify(foodLogs));
    updateDashboard();
};

// --- Feature 4: Dashboard & Charts ---
function updateDashboard() {
    // Ambil data konsumsi HARI INI saja untuk ringkasan di box Dashboard
    const todayStr = getTodayDateStr();
    const todayLogs = foodLogs.filter(l => l.date === todayStr || !l.date);

    const totalCal = todayLogs.reduce((acc, curr) => acc + curr.cal, 0);
    const target = userProfile.targetCalories;

    document.getElementById('target-calories').textContent = `${target} kcal`;
    document.getElementById('consumed-calories').textContent = `${totalCal} kcal`;
    document.getElementById('remaining-calories').textContent = `${Math.max(0, target - totalCal)} kcal`;

    renderDiary();
    if (macroChart) updateCharts(todayLogs);
}

function initCharts() {
    const macroCtx = document.getElementById('macroChart').getContext('2d');
    macroChart = new Chart(macroCtx, {
        type: 'doughnut',
        data: {
            labels: ['Protein', 'Karbo', 'Lemak'],
            datasets: [{
                data: [33, 33, 34],
                backgroundColor: ['#4ade80', '#60a5fa', '#fbbf24']
            }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });

    const progressCtx = document.getElementById('progressChart').getContext('2d');
    progressChart = new Chart(progressCtx, {
        type: 'bar', // Base tipe di set bar untuk mixed chart
        data: {
            labels: [], 
            datasets: []
        },
        options: { 
            responsive: true, 
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true } }
        }
    });
    
    updateDashboard();
}

function updateCharts(todayLogs) {
    if(!todayLogs) {
        const todayStr = getTodayDateStr();
        todayLogs = foodLogs.filter(l => l.date === todayStr || !l.date);
    }

    const p = todayLogs.reduce((s, c) => s + c.p, 0);
    const c = todayLogs.reduce((s, c) => s + c.c, 0);
    const f = todayLogs.reduce((s, c) => s + c.f, 0);

    macroChart.data.datasets[0].data = p + c + f === 0 ? [1, 1, 1] : [p, c, f];
    macroChart.update();

    // Progress Chart: Mengelompokkan data kalori selama 7 Hari Terakhir
    const labels = [];
    const consumedData = [];
    const targetData = [];

    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const tzoffset = d.getTimezoneOffset() * 60000;
        const dateStr = (new Date(d.getTime() - tzoffset)).toISOString().split('T')[0];
        
        labels.push(d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }));

        const dayLogs = foodLogs.filter(log => log.date === dateStr || (!log.date && i===0));
        const dayCals = dayLogs.reduce((sum, log) => sum + log.cal, 0);
        
        consumedData.push(dayCals);
        targetData.push(userProfile.targetCalories);
    }

    progressChart.data.labels = labels;
    progressChart.data.datasets = [
        {
            type: 'bar', // Clustered column
            label: 'Konsumsi (kcal)',
            data: consumedData,
            backgroundColor: '#0d6efd',
            borderRadius: 4
        },
        {
            type: 'line', // Target Line
            label: 'Target (kcal)',
            data: targetData,
            borderColor: '#ef4444',
            borderWidth: 2,
            fill: false,
            tension: 0.1,
            pointBackgroundColor: '#ef4444'
        }
    ];
    progressChart.update();
}