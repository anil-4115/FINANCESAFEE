# FinanceSafe college demo

The project uses plain HTML, CSS, and browser JavaScript, Express and the MongoDB driver. The selected baseline is GitHub main at 4e63905.

| Feature | Where to demonstrate it |
|---|---|
| Register, sign in and sign out | Account screen and header |
| Create, read, edit and delete income and expenses | Transactions |
| Monthly income, spending, net balance, categories and safety score | Overview |
| Explain an unusual expense, review it and retrieve its review status | Overview and Transactions |
| Scan suspicious text and explain warning signs | Scanner |
| Budgets and savings goals | Planning |
| Report log, savings simulation and quiz | Tools |

Task 4 includes four independent expense warnings, type/category checks, scoped CRUD and type, flag and month filters. Other works for either transaction type. Salary is an income category. Existing records keep their saved explanations. The dashboard summarizes the current UTC month and Planning lists savings goals separately. Tasks 5 and 6 use cookie-based authentication and existing dashboard flows. Task 7 has a rehearsed transaction walkthrough, a preview and live-edit instructions in the viva guide.

![Desktop transaction review using synthetic expenses](transactions-demo.png)

An offline scanner experiment compares the shipped rules with a small text classifier. Run and interpret it using the project diary. Before enabling any classifier for users, evaluate an independently labeled dataset with ordinary, suspicious and ambiguous cases, including language used by the intended audience.

## 12 December 2026 · Roadmap

| Milestone | Status and acceptance check |
|---|---|
| 1. Fraud assistant home | Built. Sign in and scan the scholarship example, the ordinary notice and the KYC example. Explain the matched reasons, suggested action and official help links. |
| 2. Planning | Built. Save private estimates, compare planned monthly income and expenses, and project a goal in monthly deposits. The Overview shows recorded amounts. |
| 3. Explore and compare | Built. Filter seven products, compare two and search three fictional price series. Read the daily volatility calculation in public/explore.js. |
| 4. Independent evaluation | The external spam comparison is complete. The student-specific check is pending. Have an independent reviewer label 20 suspicious, 20 ordinary and 20 ambiguous fresh messages before viewing any predictions. Compare missed scams and false positives separately. Keep the classifier offline until this review. |
| 5. Classroom trial | All six screens passed the automated classroom rehearsal. Ask five classmates to try fictional scenarios without coaching. Record confusing results, improve the interface and repeat. Rehearse the changes in VIVA_GUIDE.md. |
| 6. Release | Pending owner approval. Review the branch and run regression checks before merging or deploying. |

![Scholarship scan in the test account](scanner-demo.png)
