# BLACKOUT · 90-second pitch

Speaker notes for the [AI-narrated demo](https://blackout-relay.onrender.com/demo.mp4). The opening is a recorded walkthrough. The remaining screens come from one automated browser trial on Render.

### 0–8 seconds · The decision

A truck is leaving with 150 blankets. The road to two camps is open, but the network is down. Where should it go?

### 8–24 seconds · The problem

River Camp needs 200 blankets. A local team has already offered 120. If the warehouse sends all 150 to River, 70 go to a camp that’s already covered. Hill Camp is still waiting. BLACKOUT lets both teams catch that overlap before dispatch.

### 24–32 seconds · The proof

Here’s the actual field desk in three isolated browsers. We disabled their network access and passed signed QR images between them.

### 32–40 seconds · The blind spot

Each desk has only part of the story. Both offers look reasonable until someone brings the records together.

### 40–48 seconds · The decision

The warehouse scans the local offer. BLACKOUT flags 70 extra and finds a matching request at Hill Camp.

### 48–56 seconds · The transfer

The supplier checks the stock and signs a revised split. River has 200 promised. Hill has 70.

### 56–65 seconds · The delivery

But only 60 arrive at Hill. The camp signs for what it counted. The remaining need rises from 30 to 40.

### 65–74 seconds · The missing receipt

Look at the two shift codes. They differ because the warehouse missed the receipt. Send it again. A repeat scan adds nothing.

### 74–84 seconds · The recovery

When connectivity returns, encrypted sync brings all three desks to the same eight records. We repeated this browser trial three times. All three agreed.

### 84–90 seconds · The close

A promise isn’t a delivery. BLACKOUT keeps that difference visible, even offline.

## Judge questions

**What is different from offline messaging?** A signed offer belongs to a specific request. A final receipt replaces that promise in the totals, and a repeated scan adds nothing. The supplier can redirect an overlap to another open request.

**What does the comparison code prove?** It is a short comparison of the sorted signed record IDs on each device. Different codes show that copies differ. Matching codes are a quick consistency check. They cannot verify a person, physical goods or information missing from every device.

**What works without internet?** After setup, QR handoffs work without a network. Nearby sync requires manual pairing and a local network that allows devices to communicate. The optional encrypted relay requires internet and a shared channel key.

**What evidence do we have?** Three automated trials with fresh Chrome storage on one computer, downloaded QR images and fictional quantities. Each reproduced a 70-unit overlap, a missed receipt, repeat scanning and recovery. This is a prototype. Physical scans, human error, field adoption and actual savings remain unmeasured.

**What if the demo network fails?** Use the prepared offline desks and signed QR images. Show the two different shift codes and pass the final receipt again. Save the online sync demonstration for when internet access returns.
