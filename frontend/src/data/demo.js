export const DEMO_DATASET = {
  id: "demo-kirana-oct",
  file_id: "demo-kirana-oct",
  filename: "shop_sales_oct.csv (Demo)",
  rows_count: 30,
  cols_count: 4,
  columns: ["Item", "Qty", "Price", "Date"],
  isDemo: true,
  summary_json: {
    total_sales: 48250,
    total_profit: 12300,
    metric_name: "Price",
    trend: [4200, 4850, 5100, 6200, 7900, 9400, 10600],
    top_items: [
      { name: "Rice", value: 18500, percent: 38.3 },
      { name: "Oil", value: 15200, percent: 31.5 },
      { name: "Sugar", value: 9450, percent: 19.6 },
      { name: "Toor Dal", value: 5100, percent: 10.6 },
    ],
  },
};

