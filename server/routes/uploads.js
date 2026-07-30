const express = require("express");
const multer = require("multer");
const { v2: cloudinary } = require("cloudinary");
const auth = require("../middleware/auth");

const router = express.Router();

router.use(auth);

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024
  }
});

router.post(
  "/",
  upload.single("file"),
  async (req, res) => {

    try {

      if (!req.file) {
        return res.status(400).json({
          error: "Файл не выбран"
        });
      }

      let resourceType = "auto";

      if (req.file.mimetype.startsWith("image/")) {
        resourceType = "image";
      }

      if (
        req.file.mimetype.startsWith("video/") ||
        req.file.mimetype.startsWith("audio/")
      ) {
        resourceType = "video";
      }

      const result = await new Promise(
        (resolve, reject) => {

          const stream = cloudinary.uploader.upload_stream(
            {
              folder: "messenger",
              resource_type: resourceType
            },
            (error, result) => {

              if (error) {
                return reject(error);
              }

              resolve(result);

            }
          );

          stream.end(req.file.buffer);

        }
      );

      res.json({
        url: result.secure_url,
        publicId: result.public_id,
        type: resourceType
      });

    } catch (err) {

      console.error(
        "Ошибка загрузки файла:",
        err
      );

      res.status(500).json({
        error: "Не удалось загрузить файл"
      });

    }

  }
);

module.exports = router;
