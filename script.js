let transactions = [];

let incomeExpenseChart = null;
let savingsChart = null;
let categoryChart = null;

async function uploadFile() {
  const file = document.getElementById("fileInput").files[0];
  const status = document.getElementById("uploadStatus");

  if (!file) {
    status.textContent = "Please select a CSV or PDF file first.";
    status.className = "warning";
    return;
  }

  transactions = [];

  if (file.name.toLowerCase().endsWith(".csv")) {
    const text = await file.text();
    parseCSV(text);
  } else if (file.name.toLowerCase().endsWith(".pdf")) {
    await parsePDF(file);
  } else {
    status.textContent = "Unsupported file type. Please upload CSV or PDF.";
    status.className = "warning";
    return;
  }

  populateDropdowns();

  status.textContent = `Upload successful. ${transactions.length} transactions loaded.`;
  status.className = "good";

  showOutput("File uploaded successfully. The year, rent/utility recipient, and salary sender dropdowns are now ready.");
}

function parseCSV(text) {
  const rows = text.split(/\r?\n/).filter(row => row.trim() !== "");

  rows.forEach(row => {
    const columns = parseCSVRow(row);

    const description = columns.find(col => {
      const value = normalizeText(col);
      return (
        value.includes("transfer to") ||
        value.includes("payment from") ||
        value.includes("transfer from") ||
        value.includes("international transfer") ||
        value.includes("supermarket") ||
        value.includes("bolt") ||
        value.includes("transport") ||
        value.includes("fee") ||
        value.includes("pavi") ||
        value.includes("go") ||
        value.includes("melita") ||
        value.includes("epic") ||
        value.includes("vodafone") ||
        value.includes("drinks")
      );
    });

    const dateText = columns.find(col =>
      /\d{2}[\/.-]\d{2}[\/.-]\d{4}|\d{4}[\/.-]\d{2}[\/.-]\d{2}/.test(col)
    );

    const amount = findTransactionAmount(columns, description);

    if (description && dateText && amount !== null) {
      transactions.push({
        date: extractDate(dateText),
        description: description.trim(),
        amount,
        category: "Uncategorized"
      });
    }
  });
}

async function parsePDF(file) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  let fullText = "";

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    fullText += content.items.map(item => item.str).join(" ") + "\n";
  }

  const lines = fullText.split(/\r?\n/).filter(line => line.trim() !== "");

  lines.forEach(line => {
    const date = extractDate(line);
    const amount = extractAmount(line);

    if (date && amount !== null) {
      transactions.push({
        date,
        description: line,
        amount,
        category: "Uncategorized"
      });
    }
  });
}

function parseCSVRow(row) {
  const result = [];
  let current = "";
  let insideQuotes = false;

  for (let char of row) {
    if (char === '"') {
      insideQuotes = !insideQuotes;
    } else if (char === "," && !insideQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

function findTransactionAmount(columns, description) {
  if (!description) return null;

  const descIndex = columns.findIndex(col => col.trim() === description.trim());

  for (let i = descIndex + 1; i < columns.length; i++) {
    const value = columns[i].trim();

    if (/^-?\d+(\.\d{1,2})?$/.test(value)) {
      const amount = Number(value);

      if (amount !== 0) {
        return amount;
      }
    }
  }

  return null;
}

function extractAmount(text) {
  const matches = text.match(/-?\d{1,3}(,\d{3})*(\.\d{2})|-?\d+\.\d{2}/g);
  if (!matches) return null;

  const amount = matches[matches.length - 1];
  return Number(amount.replace(/,/g, ""));
}

function extractDate(text) {
  const match = String(text).match(/\d{2}[\/.-]\d{2}[\/.-]\d{4}|\d{4}[\/.-]\d{2}[\/.-]\d{2}/);
  if (!match) return null;

  const raw = match[0].replaceAll(".", "/").replaceAll("-", "/");
  const parts = raw.split("/");

  if (parts[0].length === 4) {
    return new Date(`${parts[0]}-${parts[1]}-${parts[2]}`);
  }

  return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
}

function normalizeText(text) {
  return String(text)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function formatName(name) {
  return name
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function isNetworkProvider(desc) {
  const text = normalizeText(desc);

  const exactNetworkProviders = [
    "go",
    "melita",
    "epic"
  ];

  if (exactNetworkProviders.includes(text)) {
    return true;
  }

  return (
    text.includes("go plc") ||
    text.includes("go p.l.c") ||
    text.includes("go mobile") ||
    text.includes("go internet") ||
    text.includes("go telecom") ||
    text.includes("melita") ||
    text.includes("melita mobile") ||
    text.includes("melita internet") ||
    text.includes("epic") ||
    text.includes("epic mobile") ||
    text.includes("epic mt") ||
    text.includes("vodafone")
  );
}

function populateDropdowns() {
  const yearSelect = document.getElementById("analysisYear");
  const rentSelect = document.getElementById("rentName");
  const salarySelect = document.getElementById("salaryName");

  const years = new Set();
  const transferToNames = new Set();
  const paymentFromNames = new Set();

  transactions.forEach(t => {
    if (t.date) {
      years.add(t.date.getFullYear());
    }

    const desc = t.description.trim();

    const transferToMatch = desc.match(/transfer to\s+(.+)/i);
    if (transferToMatch) {
      transferToNames.add(formatName(transferToMatch[1]));
    }

    const paymentFromMatch = desc.match(/payment from\s+(.+)/i);
    if (paymentFromMatch) {
      paymentFromNames.add(formatName(paymentFromMatch[1]));
    }
  });

  fillSelect(yearSelect, [...years].sort((a, b) => b - a), "Select year");
  fillSelect(rentSelect, [...transferToNames].sort(), "Select rent/utility recipient");
  fillSelect(salarySelect, [...paymentFromNames].sort(), "Select salary sender");

  autoSelectBestOptions();
}

function fillSelect(selectElement, items, placeholder) {
  selectElement.innerHTML = "";

  const defaultOption = document.createElement("option");
  defaultOption.value = "";
  defaultOption.textContent = placeholder;
  selectElement.appendChild(defaultOption);

  items.forEach(item => {
    const option = document.createElement("option");
    option.value = item;
    option.textContent = item;
    selectElement.appendChild(option);
  });
}

function autoSelectBestOptions() {
  const yearSelect = document.getElementById("analysisYear");
  const rentSelect = document.getElementById("rentName");
  const salarySelect = document.getElementById("salaryName");

  if (yearSelect.options.length > 1) {
    yearSelect.selectedIndex = 1;
  }

  for (let option of rentSelect.options) {
    if (normalizeText(option.value).includes("anthony bonnici")) {
      rentSelect.value = option.value;
      break;
    }
  }

  for (let option of salarySelect.options) {
    if (normalizeText(option.value).includes("drako limited")) {
      salarySelect.value = option.value;
      break;
    }
  }
}

function getSelectedYear() {
  const year = Number(document.getElementById("analysisYear").value);

  if (!year) {
    showOutput(`<p class="warning">Please select the year to analyze.</p>`);
    return null;
  }

  return year;
}

function getYearTransactions() {
  const year = getSelectedYear();
  if (!year) return [];

  return transactions.filter(t => t.date && t.date.getFullYear() === year);
}

function categorizeTransactions(data) {
  const rentName = normalizeText(document.getElementById("rentName").value);
  const salaryName = normalizeText(document.getElementById("salaryName").value);

  return data.map(t => {
    const desc = normalizeText(t.description);
    let category = "Other";

    if (rentName && desc.includes("transfer to") && desc.includes(rentName)) {
      category = "Rent, Water and Electricity";
    } else if (salaryName && desc.includes("payment from") && desc.includes(salaryName)) {
      category = "Salary";
    } else if (isNetworkProvider(desc)) {
      category = "Telecom / Network Provider";
    } else if (
      desc.includes("supermarket") ||
      desc.includes("grocery") ||
      desc.includes("pavi") ||
      desc.includes("lidl") ||
      desc.includes("smart") ||
      desc.includes("greens") ||
      desc.includes("welbees") ||
      desc.includes("convenience") ||
      desc.includes("drinks n") ||
      desc.includes("mini market")
    ) {
      category = "Groceries";
    } else if (
      desc.includes("bolt") ||
      desc.includes("uber") ||
      desc.includes("transport") ||
      desc.includes("malta public transport") ||
      desc.includes("fuel") ||
      desc.includes("petrol") ||
      desc.includes("bus")
    ) {
      category = "Transport";
    } else if (
      desc.includes("restaurant") ||
      desc.includes("food") ||
      desc.includes("mcdonald") ||
      desc.includes("burger") ||
      desc.includes("kfc") ||
      desc.includes("wolt") ||
      desc.includes("cafe") ||
      desc.includes("coffee") ||
      desc.includes("pizza")
    ) {
      category = "Food";
    } else if (
      desc.includes("netflix") ||
      desc.includes("spotify") ||
      desc.includes("youtube premium") ||
      desc.includes("chatgpt") ||
      desc.includes("google one") ||
      desc.includes("icloud") ||
      desc.includes("subscription") ||
      desc.includes("plus plan")
    ) {
      category = "Subscriptions";
    } else if (
      desc.includes("fee") ||
      desc.includes("charge") ||
      desc.includes("commission")
    ) {
      category = "Bank Fees";
    } else if (
      desc.includes("to pocket") ||
      desc.includes("savings")
    ) {
      category = "Savings Transfer";
    } else if (
      desc.includes("international transfer")
    ) {
      category = "International Transfer";
    } else if (
      desc.includes("transfer to")
    ) {
      category = "Personal Transfer";
    } else if (
      desc.includes("transfer from")
    ) {
      category = "Personal Income";
    } else if (
      desc.includes("cash withdrawal") ||
      desc.includes("atm")
    ) {
      category = "Cash Withdrawal";
    } else if (
      desc.includes("cinema") ||
      desc.includes("movie") ||
      desc.includes("gaming") ||
      desc.includes("steam") ||
      desc.includes("playstation")
    ) {
      category = "Entertainment";
    }

    return {
      ...t,
      category
    };
  });
}

function analyzeFullYear() {
  const data = categorizeTransactions(getYearTransactions());

  if (!data.length) {
    showOutput(`<p class="warning">No transactions found for the selected year.</p>`);
    return;
  }

  showOutput(`
    <h3>Full Year Financial Analysis</h3>
    ${buildAssessment(data)}
  `);
}

function analyzePast3Months() {
  const data = categorizeTransactions(getYearTransactions());

  if (!data.length) {
    showOutput(`<p class="warning">No transactions found for the selected year.</p>`);
    return;
  }

  const latestDate = new Date(Math.max(...data.map(t => t.date)));
  const startDate = new Date(latestDate);
  startDate.setMonth(latestDate.getMonth() - 3);

  const filtered = data.filter(t => t.date >= startDate && t.date <= latestDate);

  showOutput(`
    <h3>Spending Analysis for the Past 3 Months</h3>
    ${buildAssessment(filtered)}
  `);
}

function compareMonth() {
  const data = categorizeTransactions(getYearTransactions());

  if (!data.length) {
    showOutput(`<p class="warning">No transactions found for the selected year.</p>`);
    return;
  }

  const latestDate = new Date(Math.max(...data.map(t => t.date)));
  const currentMonth = latestDate.getMonth();
  const previousMonth = currentMonth === 0 ? 11 : currentMonth - 1;

  const current = data.filter(t => t.date.getMonth() === currentMonth);
  const previous = data.filter(t => t.date.getMonth() === previousMonth);

  const currentSpend = totalExpenses(current);
  const previousSpend = totalExpenses(previous);
  const difference = currentSpend - previousSpend;

  let html = `
    <h3>This Month vs Last Month</h3>
    <p><strong>This month spending:</strong> €${currentSpend.toFixed(2)}</p>
    <p><strong>Last month spending:</strong> €${previousSpend.toFixed(2)}</p>
  `;

  if (difference > 0) {
    html += `<p class="warning">You spent €${difference.toFixed(2)} more this month.</p>`;
  } else if (difference < 0) {
    html += `<p class="good">You spent €${Math.abs(difference).toFixed(2)} less this month.</p>`;
  } else {
    html += `<p>Your spending is the same as last month.</p>`;
  }

  html += buildAssessment(current);
  showOutput(html);
}

function showDashboard() {
  const data = categorizeTransactions(getYearTransactions());

  if (!data.length) {
    showOutput(`<p class="warning">No transactions found for the selected year.</p>`);
    return;
  }

  const monthlyData = buildMonthlyData(data);
  const categoryData = summarizeExpenses(data);

  renderIncomeExpenseChart(monthlyData);
  renderSavingsChart(monthlyData);
  renderCategoryBreakdownChart(categoryData);

  showOutput(`
    <h3>Monthly Dashboard Generated</h3>
    <p>The dashboard below shows your monthly income, expenses, savings, and category breakdown for the selected year.</p>
    ${buildAssessment(data)}
  `);
}

function buildMonthlyData(data) {
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  const monthly = months.map(month => ({
    month,
    income: 0,
    expenses: 0,
    savings: 0
  }));

  data.forEach(t => {
    const monthIndex = t.date.getMonth();

    if (t.category === "Salary" || t.category === "Personal Income") {
      monthly[monthIndex].income += Math.abs(t.amount);
    } else if (t.amount < 0) {
      monthly[monthIndex].expenses += Math.abs(t.amount);
    }
  });

  monthly.forEach(m => {
    m.savings = m.income - m.expenses;
  });

  return monthly;
}

function renderIncomeExpenseChart(monthlyData) {
  const ctx = document.getElementById("monthlyIncomeExpenseChart");

  if (incomeExpenseChart) {
    incomeExpenseChart.destroy();
  }

  incomeExpenseChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: monthlyData.map(m => m.month),
      datasets: [
        {
          label: "Income",
          data: monthlyData.map(m => m.income),
          backgroundColor: "#16a34a"
        },
        {
          label: "Expenses",
          data: monthlyData.map(m => m.expenses),
          backgroundColor: "#ef4444"
        }
      ]
    },
    options: {
      responsive: true
    }
  });
}

function renderSavingsChart(monthlyData) {
  const ctx = document.getElementById("monthlySavingsChart");

  if (savingsChart) {
    savingsChart.destroy();
  }

  savingsChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: monthlyData.map(m => m.month),
      datasets: [
        {
          label: "Savings",
          data: monthlyData.map(m => m.savings),
          borderColor: "#2563eb",
          backgroundColor: "#93c5fd",
          tension: 0.3
        }
      ]
    },
    options: {
      responsive: true
    }
  });
}

function renderCategoryBreakdownChart(categoryData) {
  const ctx = document.getElementById("categoryBreakdownChart");

  if (categoryChart) {
    categoryChart.destroy();
  }

  const labels = Object.keys(categoryData);

  const categoryColors = {
    "Salary": "#16a34a",
    "Rent, Water and Electricity": "#0ea5e9",
    "Telecom / Network Provider": "#06b6d4",
    "Groceries": "#f59e0b",
    "Transport": "#8b5cf6",
    "Food": "#ef4444",
    "Subscriptions": "#14b8a6",
    "Bank Fees": "#6b7280",
    "Savings Transfer": "#22c55e",
    "International Transfer": "#3b82f6",
    "Personal Transfer": "#ec4899",
    "Personal Income": "#84cc16",
    "Entertainment": "#f97316",
    "Cash Withdrawal": "#a855f7",
    "Other": "#9ca3af"
  };

  const backgroundColors = labels.map(label => categoryColors[label] || "#9ca3af");

  categoryChart = new Chart(ctx, {
    type: "pie",
    data: {
      labels: labels,
      datasets: [
        {
          label: "Category Breakdown",
          data: Object.values(categoryData),
          backgroundColor: backgroundColors,
          borderColor: "#ffffff",
          borderWidth: 2
        }
      ]
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: "top"
        }
      }
    }
  });
}

function calculateFinancialHealthScore(data) {
  const income = totalIncome(data);
  const expenses = totalExpenses(data);
  const summary = summarizeExpenses(data);

  const remainingBalance = income - expenses;
  const savingsRate = income > 0 ? (remainingBalance / income) * 100 : 0;

  const rentTotal = summary["Rent, Water and Electricity"] || 0;
  const subscriptionsTotal = summary["Subscriptions"] || 0;
  const bankFeesTotal = summary["Bank Fees"] || 0;
  const otherTotal = summary["Other"] || 0;
  const telecomTotal = summary["Telecom / Network Provider"] || 0;

  let score = 100;
  let reasons = [];

  if (income <= 0) {
    score -= 35;
    reasons.push("No salary income was detected.");
  }

  if (remainingBalance < 0) {
    score -= 30;
    reasons.push("Expenses are higher than detected income.");
  } else if (savingsRate < 5) {
    score -= 20;
    reasons.push("Savings rate is very low.");
  } else if (savingsRate < 10) {
    score -= 12;
    reasons.push("Savings rate is below the recommended level.");
  } else if (savingsRate < 20) {
    score -= 5;
    reasons.push("Savings rate is acceptable but can still improve.");
  } else {
    reasons.push("Savings rate is strong.");
  }

  if (income > 0 && rentTotal / income > 0.4) {
    score -= 15;
    reasons.push("Housing and utility cost is high compared with income.");
  } else if (income > 0 && rentTotal / income <= 0.35 && rentTotal > 0) {
    reasons.push("Housing and utility cost is within a manageable range.");
  }

  if (income > 0 && subscriptionsTotal / income > 0.08) {
    score -= 8;
    reasons.push("Subscription spending is relatively high.");
  }

  if (bankFeesTotal > 25) {
    score -= 5;
    reasons.push("Bank fees are noticeable and may need review.");
  }

  if (telecomTotal > 0) {
    reasons.push("Telecom or network provider payments were detected and separated from Other.");
  }

  if (expenses > 0 && otherTotal / expenses > 0.25) {
    score -= 7;
    reasons.push("A noticeable amount is still categorized as Other, reducing analysis accuracy.");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let rating = "";
  let className = "";

  if (score >= 85) {
    rating = "Excellent";
    className = "score-excellent";
  } else if (score >= 70) {
    rating = "Good";
    className = "score-good";
  } else if (score >= 50) {
    rating = "Needs Attention";
    className = "score-warning";
  } else {
    rating = "Critical";
    className = "score-critical";
  }

  return {
    score,
    rating,
    className,
    reasons
  };
}

function buildFinancialHealthScore(data) {
  const health = calculateFinancialHealthScore(data);

  return `
    <div class="health-score-card">
      <h3>Financial Health Score</h3>

      <div class="score-circle ${health.className}">
        <span>${health.score}</span>
        <small>/ 100</small>
      </div>

      <p class="score-rating ${health.className}">${health.rating}</p>

      <ul>
        ${health.reasons.map(reason => `<li>${reason}</li>`).join("")}
      </ul>
    </div>
  `;
}

function detectRecurringPayments(data) {
  const grouped = {};

  data.forEach(t => {
    if (t.amount >= 0) return;

    const key = normalizeRecurringKey(t.description);

    if (!grouped[key]) {
      grouped[key] = [];
    }

    grouped[key].push(t);
  });

  const recurring = [];

  Object.entries(grouped).forEach(([name, items]) => {
    if (items.length < 2) return;

    const months = new Set(items.map(t => `${t.date.getFullYear()}-${t.date.getMonth() + 1}`));
    const amounts = items.map(t => Math.abs(t.amount));
    const averageAmount = amounts.reduce((sum, value) => sum + value, 0) / amounts.length;

    const minAmount = Math.min(...amounts);
    const maxAmount = Math.max(...amounts);
    const variation = averageAmount > 0 ? ((maxAmount - minAmount) / averageAmount) * 100 : 0;

    if (months.size >= 2 && variation <= 25) {
      recurring.push({
        name,
        count: items.length,
        months: months.size,
        averageAmount,
        category: items[0].category
      });
    }
  });

  return recurring.sort((a, b) => b.averageAmount - a.averageAmount);
}

function normalizeRecurringKey(description) {
  let desc = normalizeText(description);

  desc = desc.replace(/\d+/g, "");
  desc = desc.replace(/eur/g, "");
  desc = desc.replace(/card payment/g, "");
  desc = desc.replace(/transfer to/g, "");
  desc = desc.replace(/payment from/g, "");
  desc = desc.replace(/international transfer to/g, "");
  desc = desc.replace(/[^a-z\s]/g, "");
  desc = desc.replace(/\s+/g, " ").trim();

  return desc || "Unknown";
}

function buildRecurringPaymentsSection(data) {
  const recurring = detectRecurringPayments(data);

  if (!recurring.length) {
    return `
      <div class="insight-card">
        <h3>Smart Recurring Payment Detection</h3>
        <p>No clear recurring payment pattern was detected for the selected period.</p>
      </div>
    `;
  }

  return `
    <div class="insight-card">
      <h3>Smart Recurring Payment Detection</h3>
      <p>The app detected these possible recurring payments based on repeated descriptions and similar amounts:</p>

      <table>
        <thead>
          <tr>
            <th>Description</th>
            <th>Category</th>
            <th>Occurrences</th>
            <th>Months</th>
            <th>Average Amount</th>
          </tr>
        </thead>
        <tbody>
          ${recurring.map(item => `
            <tr>
              <td>${toTitleCase(item.name)}</td>
              <td>${item.category}</td>
              <td>${item.count}</td>
              <td>${item.months}</td>
              <td>€${item.averageAmount.toFixed(2)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function buildAIRecommendations(data) {
  const income = totalIncome(data);
  const expenses = totalExpenses(data);
  const summary = summarizeExpenses(data);
  const recurring = detectRecurringPayments(data);

  const remainingBalance = income - expenses;
  const savingsRate = income > 0 ? (remainingBalance / income) * 100 : 0;

  const rentTotal = summary["Rent, Water and Electricity"] || 0;
  const groceriesTotal = summary["Groceries"] || 0;
  const transportTotal = summary["Transport"] || 0;
  const foodTotal = summary["Food"] || 0;
  const subscriptionsTotal = summary["Subscriptions"] || 0;
  const personalTransferTotal = summary["Personal Transfer"] || 0;
  const savingsTransferTotal = summary["Savings Transfer"] || 0;
  const telecomTotal = summary["Telecom / Network Provider"] || 0;
  const otherTotal = summary["Other"] || 0;

  let recommendations = [];

  if (income === 0) {
    recommendations.push("Salary income was not detected. Check if the selected salary sender is correct, because the analysis depends heavily on accurate income detection.");
  }

  if (income > 0 && savingsRate >= 20) {
    recommendations.push("Your savings rate is strong. Continue keeping fixed expenses controlled and consider moving extra cash into planned savings or emergency funds.");
  } else if (income > 0 && savingsRate >= 10) {
    recommendations.push("Your savings rate is acceptable, but you can still improve it by reviewing flexible spending such as food, transport, subscriptions, and personal transfers.");
  } else if (income > 0 && savingsRate > 0) {
    recommendations.push("Your savings rate is low. Try setting a monthly savings target first before spending on flexible categories.");
  } else if (income > 0) {
    recommendations.push("Your expenses are higher than or equal to your income. Focus first on reducing non-essential expenses and personal transfers.");
  }

  if (income > 0 && rentTotal / income > 0.4) {
    recommendations.push("Housing and utility payments are taking a large part of your income. This may be normal depending on your location, but it limits savings flexibility.");
  }

  if (groceriesTotal > 0 && income > 0 && groceriesTotal / income > 0.18) {
    recommendations.push("Groceries are a noticeable cost area. Review supermarket spending and check if some purchases are convenience-based rather than essential.");
  }

  if (foodTotal > 0 && income > 0 && foodTotal / income > 0.12) {
    recommendations.push("Food or restaurant spending is relatively high. Reducing delivery or eating out could improve your monthly savings.");
  }

  if (transportTotal > 0 && income > 0 && transportTotal / income > 0.10) {
    recommendations.push("Transport spending is significant. Review repeated taxi or ride-hailing transactions and compare them with public transport options.");
  }

  if (subscriptionsTotal > 0) {
    recommendations.push("Review subscriptions and recurring plan fees. Cancel any service that is not used regularly.");
  }

  if (telecomTotal > 0) {
    recommendations.push("Telecom or network provider payments were detected. Review Go, Melita, or Epic plans to confirm if the current package still matches your usage and budget.");
  }

  if (personalTransferTotal > income * 0.15 && income > 0) {
    recommendations.push("Personal transfers are a major spending area. Separate necessary support payments from optional transfers to understand the real pressure.");
  }

  if (savingsTransferTotal > 0) {
    recommendations.push("Savings transfers were detected. This is positive because it shows intentional saving behavior.");
  }

  if (recurring.length > 0) {
    recommendations.push(`The app detected ${recurring.length} possible recurring payment pattern(s). Review them to confirm which are essential and which can be reduced or cancelled.`);
  }

  if (otherTotal > expenses * 0.2 && expenses > 0) {
    recommendations.push("Some spending is still categorized as Other. Add more merchant rules later to improve accuracy.");
  }

  if (!recommendations.length) {
    recommendations.push("Your financial activity looks balanced based on the uploaded data. Continue monitoring monthly trends.");
  }

  return `
    <div class="ai-recommendation-card">
      <h3>AI Financial Recommendation</h3>
      <p>Based on the detected income, expenses, categories, recurring payments, and savings rate:</p>

      <ul>
        ${recommendations.map(item => `<li>${item}</li>`).join("")}
      </ul>
    </div>
  `;
}

function buildAssessment(data) {
  const income = totalIncome(data);
  const expenses = totalExpenses(data);
  const summary = summarizeExpenses(data);

  const rentTotal = summary["Rent, Water and Electricity"] || 0;
  const groceriesTotal = summary["Groceries"] || 0;
  const transportTotal = summary["Transport"] || 0;
  const subscriptionsTotal = summary["Subscriptions"] || 0;
  const telecomTotal = summary["Telecom / Network Provider"] || 0;
  const bankFeesTotal = summary["Bank Fees"] || 0;
  const savingsTransferTotal = summary["Savings Transfer"] || 0;
  const personalTransferTotal = summary["Personal Transfer"] || 0;
  const otherTotal = summary["Other"] || 0;

  const remainingBalance = income - expenses;
  const savingsRate = income > 0 ? (remainingBalance / income) * 100 : 0;
  const expenseRate = income > 0 ? (expenses / income) * 100 : 0;

  const sortedExpenses = Object.entries(summary)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  let conclusion = "";

  if (income === 0) {
    conclusion = "The app could not detect salary income for this period. Please verify the salary sender selected.";
  } else if (remainingBalance > 0 && savingsRate >= 20) {
    conclusion = "Overall, your financial position looks healthy for the selected period.";
  } else if (remainingBalance > 0 && savingsRate >= 10) {
    conclusion = "Overall, your financial position is stable, but there is still room to improve savings.";
  } else if (remainingBalance > 0) {
    conclusion = "Overall, your finances are positive, but the remaining margin is low.";
  } else {
    conclusion = "Overall, your financial position needs attention because expenses are exceeding detected income.";
  }

  let notes = [];

  notes.push(`Detected income: €${income.toFixed(2)}.`);
  notes.push(`Detected expenses: €${expenses.toFixed(2)}.`);
  notes.push(`Estimated remaining balance: €${remainingBalance.toFixed(2)}.`);

  if (income > 0) {
    notes.push(`Expense rate: ${expenseRate.toFixed(1)}% of income.`);
    notes.push(`Savings rate: ${savingsRate.toFixed(1)}% of income.`);
  }

  if (rentTotal > 0 && income > 0) {
    const rentRate = (rentTotal / income) * 100;
    notes.push(`Rent, water, and electricity represent ${rentRate.toFixed(1)}% of detected income.`);
  } else if (rentTotal === 0) {
    notes.push("No rent, water, and electricity payment was detected. Please verify the recipient selected.");
  }

  if (telecomTotal > 0) {
    notes.push(`Telecom or network provider payments were detected: €${telecomTotal.toFixed(2)}.`);
  }

  if (otherTotal > expenses * 0.2 && expenses > 0) {
    notes.push("Other spending is still noticeable. You can add more category rules later for better accuracy.");
  }

  return `
    <hr>

    ${buildFinancialHealthScore(data)}

    ${buildRecurringPaymentsSection(data)}

    ${buildAIRecommendations(data)}

    <h3>Overall Financial Assessment</h3>

    <p><strong>${conclusion}</strong></p>

    <p>Your transaction history suggests:</p>
    <ul>
      ${notes.map(note => `<li>${note}</li>`).join("")}
    </ul>

    <p>The main cost pressure for this period is:</p>
    <ol>
      ${
        sortedExpenses.length
          ? sortedExpenses.map(([category, amount]) => `<li>${category}: €${amount.toFixed(2)}</li>`).join("")
          : "<li>No expenses detected.</li>"
      }
    </ol>

    <h4>Detected Totals</h4>
    <p><strong>Salary / Income:</strong> €${income.toFixed(2)}</p>
    <p><strong>Total Expenses:</strong> €${expenses.toFixed(2)}</p>
    <p><strong>Estimated Remaining Balance:</strong> €${remainingBalance.toFixed(2)}</p>
    <p><strong>Expense Rate:</strong> ${expenseRate.toFixed(1)}%</p>
    <p><strong>Savings Rate:</strong> ${savingsRate.toFixed(1)}%</p>

    <h4>Category Breakdown</h4>
    <p><strong>Rent, Water and Electricity:</strong> €${rentTotal.toFixed(2)}</p>
    <p><strong>Telecom / Network Provider:</strong> €${telecomTotal.toFixed(2)}</p>
    <p><strong>Groceries:</strong> €${groceriesTotal.toFixed(2)}</p>
    <p><strong>Transport:</strong> €${transportTotal.toFixed(2)}</p>
    <p><strong>Subscriptions:</strong> €${subscriptionsTotal.toFixed(2)}</p>
    <p><strong>Bank Fees:</strong> €${bankFeesTotal.toFixed(2)}</p>
    <p><strong>Savings Transfer:</strong> €${savingsTransferTotal.toFixed(2)}</p>
    <p><strong>Personal Transfer:</strong> €${personalTransferTotal.toFixed(2)}</p>
    <p><strong>Other:</strong> €${otherTotal.toFixed(2)}</p>
  `;
}

function summarizeExpenses(data) {
  const summary = {};

  data.forEach(t => {
    if (t.amount < 0 && t.category !== "Salary" && t.category !== "Personal Income") {
      summary[t.category] = (summary[t.category] || 0) + Math.abs(t.amount);
    }
  });

  return summary;
}

function totalIncome(data) {
  return data
    .filter(t => t.category === "Salary" || t.category === "Personal Income")
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
}

function totalExpenses(data) {
  return data
    .filter(t => t.amount < 0 && t.category !== "Salary" && t.category !== "Personal Income")
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
}

function toTitleCase(text) {
  return String(text)
    .toLowerCase()
    .replace(/\b\w/g, char => char.toUpperCase());
}

function showOutput(message) {
  document.getElementById("output").innerHTML = message;
}