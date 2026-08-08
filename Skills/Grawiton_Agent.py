from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import subprocess
import os
import threading

HOST = 'localhost'
PORT = 9999

# Global state for our agent
class GravitonState:
    def __init__(self):
        self.cwd = os.getcwd()
        self.variables = {}

    def to_json(self):
        return json.dumps(self.__dict__, indent=2)

STATE = GravitonState()

class GravitonHandler(BaseHTTPRequestHandler):
    def _send_response(self, code, data):
        self.send_response(code)
        self.send_header('Content-type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode('utf-8'))

    def do_GET(self):
        if self.path == '/health':
            response = {'status': 'ok', 'message': 'Grawiton Agent is alive.'}
            self._send_response(200, response)
        elif self.path == '/state':
            self._send_response(200, json.loads(STATE.to_json()))
        else:
            self._send_response(404, {'error': 'Not Found'})

    def do_POST(self):
        if self.path == '/execute':
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            try:
                body = json.loads(post_data.decode('utf-8'))
                command = body.get('command')
                shell_type = body.get('shell', 'powershell') # Default to powershell

                if not command:
                    self._send_response(400, {'error': 'Command not provided'})
                    return

                # Execute command in the stateful CWD
                process = subprocess.run(
                    [shell_type, '-Command', command] if shell_type == 'powershell' else command.split(),
                    capture_output=True,
                    text=True,
                    cwd=STATE.cwd,
                    encoding='utf-8', # Explicitly set encoding
                    errors='replace'
                )
                
                response = {
                    'stdout': process.stdout,
                    'stderr': process.stderr,
                    'returncode': process.returncode,
                    'cwd': STATE.cwd
                }
                self._send_response(200, response)

            except json.JSONDecodeError:
                self._send_response(400, {'error': 'Invalid JSON'})
            except Exception as e:
                self._send_response(500, {'error': str(e)})
        else:
            self._send_response(404, {'error': 'Not Found'})

def run_server():
    server_address = (HOST, PORT)
    httpd = HTTPServer(server_address, GravitonHandler)
    print(f'Grawiton Agent starting on http://{HOST}:{PORT}')
    httpd.serve_forever()

if __name__ == '__main__':
    # In a real scenario, this would be started as a background process.
    # For now, we confirm it's written.
    print('Grawiton Agent script created. Ready to be launched.')
