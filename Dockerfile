# For Render / any Docker host. On cPanel you don't need this — just upload the files.
FROM php:8.3-apache

RUN a2enmod rewrite headers \
 && sed -ri 's!AllowOverride None!AllowOverride All!g' /etc/apache2/apache2.conf \
 && { echo 'upload_max_filesize=32M'; echo 'post_max_size=34M'; echo 'max_execution_time=300'; } > /usr/local/etc/php/conf.d/uploads.ini

COPY . /var/www/html/
ENV DATA_DIR=/var/data
RUN mkdir -p /var/data && chown -R www-data:www-data /var/data /var/www/html

# Render passes $PORT; Apache listens on it (defaults to 80 elsewhere)
CMD ["sh", "-c", "sed -i \"s/Listen 80/Listen ${PORT:-80}/\" /etc/apache2/ports.conf && sed -i \"s/:80>/:${PORT:-80}>/\" /etc/apache2/sites-available/000-default.conf && mkdir -p /var/data && chown -R www-data:www-data /var/data && apache2-foreground"]
