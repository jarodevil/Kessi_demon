import sys
import os
import json
import piexif
import cv2
import mediapipe as mp

def main():
    if len(sys.argv) < 3:
        print(json.dumps({"success": False, "error": "Brak wymaganych argumentów: <image_path> <metadata>"}))
        sys.exit(1)

    image_path = sys.argv[1]
    metadata_text = sys.argv[2]

    if not os.path.exists(image_path):
        print(json.dumps({"success": False, "error": f"Plik nie istnieje: {image_path}"}))
        sys.exit(1)

    try:
        # 1. Lokalne rozpoznawanie twarzy za pomocą MediaPipe (BEZ CHMURY, pełna prywatność)
        mp_face_detection = mp.solutions.face_detection
        face_detected = False
        
        # Wczytanie obrazu
        image = cv2.imread(image_path)
        if image is None:
            print(json.dumps({"success": False, "error": "Nie można wczytać obrazu przez OpenCV."}))
            sys.exit(1)

        # Konwersja BGR do RGB dla MediaPipe
        image_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)

        with mp_face_detection.FaceDetection(model_selection=1, min_detection_confidence=0.5) as face_detection:
            results = face_detection.process(image_rgb)
            if results.detections:
                face_detected = True
                num_faces = len(results.detections)
            else:
                num_faces = 0

        # 2. Bezpieczna modyfikacja EXIF (bez modyfikacji pikseli obrazu)
        try:
            exif_dict = piexif.load(image_path)
        except Exception:
            exif_dict = {"0th": {}, "Exif": {}, "GPS": {}, "1st": {}, "thumbnail": None}

        # Zapisz wizerunek/prawa autorskie w Artist oraz ImageDescription
        exif_dict["0th"][piexif.ImageIFD.Artist] = metadata_text.encode('utf-8')
        exif_dict["0th"][piexif.ImageIFD.ImageDescription] = (metadata_text + f" (Faces detected: {num_faces})").encode('utf-8')
        exif_dict["0th"][piexif.ImageIFD.Copyright] = "Jaro Devil - Wszelkie prawa zastrzeżone".encode('utf-8')

        exif_bytes = piexif.dump(exif_dict)
        piexif.insert(exif_bytes, image_path)

        print(json.dumps({
            "success": True, 
            "faces_detected": num_faces,
            "message": f"EXIF zaktualizowany. Zapisano metadane: {metadata_text}",
            "file": image_path
        }))

    except ImportError as e:
        print(json.dumps({"success": False, "error": f"Brak biblioteki. Wykonaj: pip install mediapipe piexif opencv-python. Szczegóły: {e}"}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))

if __name__ == "__main__":
    main()
