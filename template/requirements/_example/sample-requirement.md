# Sample requirement (use to test the agent)

**From:** Sales Ops, Acme Industrial
**Title:** Volume discounts and SAP order sync

1. Sales reps quote our "Industrial Pump" bundle (pump + motor + optional install service).
2. Customers buying more than 50 pumps get tiered discounts: 51–100 = 5%, 101+ = 10%.
3. Any quote with total discount above 20% needs approval from the Regional Sales Manager; above 30% also needs the VP Sales.
4. When a quote is accepted and the order is activated, the order must be sent to SAP S/4HANA within 5 minutes. SAP returns an SAP Order Number that must be stored on the Salesforce Order.
5. If SAP is down, orders must not be lost and the sales ops team must be alerted.
6. Need a report of orders that failed to sync.
7. Go-live desired before end of next quarter.
