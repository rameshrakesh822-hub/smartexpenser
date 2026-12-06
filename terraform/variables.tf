variable "instance_type" {
  description = "Free Tier eligible EC2 instance type"
  type        = string
  default     = "t3.micro"
}

variable "key_name" {
  description = "Existing AWS EC2 key pair name"
  type        = string
}

variable "ssh_allowed_cidr" {
  description = "Your public IP address in CIDR format"
  type        = string

  validation {
    condition     = can(cidrhost(var.ssh_allowed_cidr, 0))
    error_message = "Enter a valid CIDR, for example 203.0.113.10/32."
  }
}

variable "project_name" {
  description = "Project name"
  type        = string
  default     = "Smart-Expense-Tracker"
}
