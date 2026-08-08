// Wersja 4 - Użycie standardu AES-GCM dla pełnej kompatybilności
package main

import (
	"crypto/aes"
	"crypto/cipher"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/ioutil"
	"os"
	"os/exec"
)

func decrypt(key, data []byte) ([]byte, error) {
	// Format pliku: nonce (12B) + tag (16B) + ciphertext (reszta)
	nonceSize := 12
	tagSize := 16

	if len(data) < nonceSize+tagSize {
		return nil, errors.New("ciphertext is too short")
	}

	nonce := data[:nonceSize]
	tag := data[nonceSize : nonceSize+tagSize]
	ciphertext := data[nonceSize+tagSize:]

	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}

	aesgcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}

	// Łączymy tag z ciphertextem, bo tak oczekuje funkcja Open w Go
	combinedCiphertext := append(ciphertext, tag...)

	plaintext, err := aesgcm.Open(nil, nonce, combinedCiphertext, nil)
	if err != nil {
		return nil, err
	}

	return plaintext, nil
}

func main() {
	filePath := flag.String("file", "", "Path to the encrypted .veil file")
	keyStr := flag.String("key", "", "32-byte secret key for decryption")
	flag.Parse()

	if *filePath == "" || *keyStr == "" {
		fmt.Println("Usage: VeilRunner.exe -file <path_to_file> -key <secret_key>")
		os.Exit(1)
	}

	key := []byte(*keyStr)
	if len(key) != 32 {
		fmt.Println("Error: Key must be 32 bytes long.")
		os.Exit(1)
	}

	encryptedData, err := ioutil.ReadFile(*filePath)
	if err != nil {
		fmt.Printf("Error reading file: %v\n", err)
		os.Exit(1)
	}

	decryptedScript, err := decrypt(key, encryptedData)
	if err != nil {
		fmt.Printf("FATAL: Error decrypting script: %v\n", err)
		os.Exit(1)
	}

	cmd := exec.Command("powershell.exe", "-NoProfile", "-Command", "-")
	stdin, err := cmd.StdinPipe()
	if err != nil {
		fmt.Printf("Error creating stdin pipe: %v\n", err)
		os.Exit(1)
	}

	go func() {
		defer stdin.Close()
		io.WriteString(stdin, string(decryptedScript))
	}()

	output, err := cmd.CombinedOutput()
	if err != nil {
		fmt.Printf("Error executing script: %v\n", err)
	}

	fmt.Println(string(output))
}