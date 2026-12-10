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
