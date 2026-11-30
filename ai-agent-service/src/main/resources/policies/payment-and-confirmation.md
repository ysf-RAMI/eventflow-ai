# Payment and booking confirmation

## Payment is simulated
Payment in this version is a simulation. No real money is collected and no card is charged.

## You confirm the payment step yourself
The customer must explicitly confirm the payment step. The AI assistant cannot pay or confirm a payment on your behalf.

## When a booking is confirmed
A booking becomes confirmed only after the simulated payment succeeds and the system confirms that your seats are still held. If the payment fails, or the hold expires before confirmation, the booking is not confirmed.

## Paying twice
Repeating the payment step for the same booking does not create a second payment.
