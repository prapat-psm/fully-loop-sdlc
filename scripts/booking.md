# Flow

~~~mermaid
flowchart TD
  request["ส่งคำขอจอง"]
  request -->|submit| check
  check["ตรวจช่วงเวลา"]
  check -->|busy| rejected
  rejected["ปฏิเสธการจอง"]
  check -->|free| save
  save["บันทึกแบบ atomic"]
  save -->|committed| confirmed
  confirmed["จองสำเร็จ"]
  save -->|conflict| rejected
~~~

|Case|Trace|Expected|Actual|Result|
|---|---|---|---|---|
|success|request → submit → check → free → save → committed → confirmed|confirmed|confirmed|PASS|
|fail-busy|request → submit → check → busy → rejected|rejected|rejected|PASS|
|fail-race|request → submit → check → free → save → conflict → rejected|rejected|rejected|PASS|
