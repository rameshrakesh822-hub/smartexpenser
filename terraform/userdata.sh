
#!/bin/bash

set -euxo pipefail

exec > >(tee -a /var/log/user-data.log) 2>&1

echo "Starting Smart Expense Tracker EC2 setup"

# Update Ubuntu
apt-get update -y
apt-get upgrade -y

# Install required packages
apt-get install -y \
    ca-certificates \
    curl \
    gnupg \
    fontconfig \
    openjdk-21-jre \
    docker.io \
    docker-compose-v2

# Enable Docker
systemctl enable docker
systemctl start docker

# Add Ubuntu user to Docker group
usermod -aG docker ubuntu

# Install Jenkins repository key
install -m 0755 -d /etc/apt/keyrings

curl -fsSL https://pkg.jenkins.io/debian-stable/jenkins.io-2026.key \
    -o /etc/apt/keyrings/jenkins-keyring.asc

chmod 644 /etc/apt/keyrings/jenkins-keyring.asc

# Add Jenkins repository
echo "deb [signed-by=/etc/apt/keyrings/jenkins-keyring.asc] https://pkg.jenkins.io/debian-stable binary/" \
    > /etc/apt/sources.list.d/jenkins.list

# Install Jenkins
apt-get update -y
apt-get install -y jenkins

# Give Jenkins Docker access
usermod -aG docker jenkins

# Enable Jenkins
systemctl enable jenkins
systemctl restart jenkins

# Create 2 GB swap file if it does not exist
if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "Smart Expense Tracker EC2 setup completed"
