
output "instance_id" {
  description = "EC2 Instance ID"
  value       = aws_instance.expense_server.id
}

output "public_ip" {
  description = "EC2 Public IP"
  value       = aws_instance.expense_server.public_ip
}

output "website_url" {
  description = "Smart Expense Tracker website"
  value       = "http://${aws_instance.expense_server.public_ip}"
}

output "jenkins_url" {
  description = "Jenkins dashboard"
  value       = "http://${aws_instance.expense_server.public_ip}:8080"
}

output "security_group_id" {
  description = "New Security Group ID"
  value       = aws_security_group.expense_sg.id
}
