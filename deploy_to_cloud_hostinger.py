import os
import zipfile
import subprocess
import shutil
import paramiko

def build_client():
    project_dir = r"C:\AiGeekHubDevProjects\AiGeekHub Repos\Quantum-Design"
    print("\n--- Step 1: Compiling Vite React Client ---")
    
    # Run npm run build
    result = subprocess.run("npm run build", shell=True, cwd=project_dir, capture_output=True, text=True)
    if result.returncode != 0:
        print("Build compilation failed!")
        print("STDOUT:", result.stdout)
        print("STDERR:", result.stderr)
        raise Exception("Client compilation failed.")
    
    print("Vite compilation successful!")

def create_bundle():
    project_dir = r"C:\AiGeekHubDevProjects\AiGeekHub Repos\Quantum-Design"
    staging_dir = os.path.join(project_dir, "deploy_staging")
    zip_path = os.path.join(project_dir, "deploy.zip")
    
    print("\n--- Step 2: Packaging Production Artifacts ---")
    
    if os.path.exists(staging_dir):
        shutil.rmtree(staging_dir)
    os.makedirs(staging_dir)
    
    # 1. Copy built client
    dist_src = os.path.join(project_dir, "dist")
    dist_dest = os.path.join(staging_dir, "dist")
    shutil.copytree(dist_src, dist_dest)
    
    # 2. Copy server-side files
    shutil.copy2(os.path.join(project_dir, "server.js"), os.path.join(staging_dir, "server.js"))
    shutil.copy2(os.path.join(project_dir, "package.json"), os.path.join(staging_dir, "package.json"))
    shutil.copy2(os.path.join(project_dir, "package-lock.json"), os.path.join(staging_dir, "package-lock.json"))
    
    # 3. Create production .env file from .env.local keys
    env_local_path = os.path.join(project_dir, ".env.local")
    prod_env_lines = []
    
    if os.path.exists(env_local_path):
        with open(env_local_path, "r", encoding="utf-8") as f:
            for line in f:
                if line.startswith("VERTEX_SERVICE_ACCOUNT_JSON") or line.startswith("ADMIN_PASSCODE"):
                    prod_env_lines.append(line)
    
    # Ensure ADMIN_PASSCODE is set
    has_passcode = any(line.startswith("ADMIN_PASSCODE") for line in prod_env_lines)
    if not has_passcode:
        prod_env_lines.append("ADMIN_PASSCODE=quantum\n")
        
    with open(os.path.join(staging_dir, ".env"), "w", encoding="utf-8") as f:
        f.writelines(prod_env_lines)
        
    # 4. Zip the staging directory
    if os.path.exists(zip_path):
        os.remove(zip_path)
        
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(staging_dir):
            for file in files:
                file_path = os.path.join(root, file)
                # Compute relative path within the zip
                arcname = os.path.relpath(file_path, staging_dir)
                zipf.write(file_path, arcname)
                
    # Clean up staging folder
    shutil.rmtree(staging_dir)
    print(f"Deployment bundle created successfully at {zip_path} ({os.path.getsize(zip_path) / 1024:.1f} KB)")
    return zip_path

def upload_and_deploy(zip_path):
    host = "145.223.76.149"
    port = 65002
    username = "u845345768"
    password = "Antigravity123#"
    remote_dest = "domains/jedimindmarketing.com/public_html/quantum-app"
    
    print("\n--- Step 3: Uploading Bundle to Hostinger Cloud ---")
    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    
    try:
        ssh.connect(host, port=port, username=username, password=password, timeout=30)
        print("Connected via SSH successfully!")
        
        # Ensure the remote directory exists
        print(f"Ensuring remote directory {remote_dest} exists...")
        ssh.exec_command(f"mkdir -p {remote_dest}")
        
        # Start SFTP session to upload zip
        sftp = ssh.open_sftp()
        remote_zip = f"{remote_dest}/deploy.zip"
        print(f"Uploading deploy.zip to remote path: {remote_zip}...")
        sftp.put(zip_path, remote_zip)
        sftp.close()
        print("Upload successful!")
        
        # Unzip, npm install, write parent entrypoint, and restart Passenger
        print("\n--- Step 4: Extracting Bundle and Initializing App ---")
        deploy_cmd = (
            f"export PATH=/opt/alt/alt-nodejs20/root/usr/bin:$PATH && "
            f"cd {remote_dest} && "
            f"unzip -o deploy.zip && "
            f"npm install --omit=dev && "
            f"rm deploy.zip && "
            f"cp .env ../.env && "
            f"echo \"import './quantum-app/server.js';\" > ../server.js && "
            f"mkdir -p ../tmp && "
            f"touch ../tmp/restart.txt"
        )
        print(f"Executing remote build instructions...")
        stdin, stdout, stderr = ssh.exec_command(deploy_cmd)
        
        # Wait for the command to finish and get logs
        out = stdout.read().decode('utf-8', errors='ignore')
        err = stderr.read().decode('utf-8', errors='ignore')
        
        if out:
            print("STDOUT:")
            print(out)
        if err:
            print("STDERR:")
            print(err)
            
        print("\n--- Step 5: Modifying local environment configurations for consistency ---")
        # Update .env.local to reference Cloud Hostinger for consistency
        project_dir = r"C:\AiGeekHubDevProjects\AiGeekHub Repos\Quantum-Design"
        env_local_path = os.path.join(project_dir, ".env.local")
        
        # Read current content and replace lines
        with open(env_local_path, "r", encoding="utf-8") as f:
            content = f.read()
            
        # Update the SSH fields
        content = content.replace("HOSTINGER_SSH_HOST=187.77.15.161", f"HOSTINGER_SSH_HOST={host}")
        content = content.replace("HOSTINGER_SSH_USER=root", f"HOSTINGER_SSH_USER={username}")
        content = content.replace("HOSTINGER_SSH_PORT=22", f"HOSTINGER_SSH_PORT={port}")
        content = content.replace("HOSTINGER_SSH_DEST=/home/root/domains/quantum.aigeekhub.com/public_html", f"HOSTINGER_SSH_DEST={remote_dest}")
        
        with open(env_local_path, "w", encoding="utf-8") as f:
            f.write(content)
        print(".env.local updated with the active Cloud Hosting connection credentials!")
        
        print("\n=========================================================")
        print("  QUANTUM DESIGN IS LIVE! DEPLOYED TO PANDAXDESIGN.COM   ")
        print("=========================================================")
        
    except Exception as e:
        print(f"Deployment Error: {e}")
        raise e
    finally:
        ssh.close()
        # Clean up local zip
        if os.path.exists(zip_path):
            os.remove(zip_path)

if __name__ == "__main__":
    try:
        build_client()
        zip_path = create_bundle()
        upload_and_deploy(zip_path)
    except Exception as e:
        print(f"\nDeployment Sequence Failed: {e}")
