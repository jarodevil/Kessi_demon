// Wersja 7 - Poprawiona. Usunięto zbędny import.
package main

import (
	"fmt"
	"os"
	"os/exec"
)

var encodedScript = "__BASE64_SCRIPT_PLACEHOLDER__"

func main() {
	cmd := exec.Command("powershell.exe", "-NoProfile", "-EncodedCommand", encodedScript)

	output, err := cmd.CombinedOutput()
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error executing script: %v\nOutput: %s\n", err, string(output))
		os.Exit(1)
	}

	fmt.Println(string(output))
}